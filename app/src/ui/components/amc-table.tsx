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

import { NotesFold } from './notes-fold.tsx';
import type { AppState, Store } from '../store.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import type { DisplayUnit, Review } from '../../model/review.ts';
import type { AmcRowVM, AmcVM } from '../../views/overlap-vm.ts';
import {
  AMC_EMPTY, AMC_EXCLUDED_TITLE, AMC_RULING, amcBookLine, amcCaption, amcExactRule, amcExcludedLine, amcOutsideLine, buildAmcVM, type AmcLine,
} from '../../views/amc.ts';
import { scopeOptions } from '../../views/scope-options.ts';
import { unitHeader } from '../../views/format.ts';
import { Group } from './group.tsx';
import { FigureCell, FigureText } from './figure-text.tsx';
import { InsightLine } from './insight-line.tsx'; // W-187: the live insight line (C-11)
import { amcInsight } from '../../views/insights.ts';

// W-114 (ticket check 9, W-114 amendment 2): the ruling, the exact-share rule and the sentences around the table are views/amc.ts's,
// shared with the workbook's Fund Houses sheet; re-exported here for the callers that import them from this file.
export { AMC_RULING, amcExactRule } from '../../views/amc.ts';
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

/** A line of views/amc.ts: its text pieces, and each figure drawn as FigureText. */
function Line({ line }: { line: AmcLine }) {
  return <>{line.map((p) => (typeof p === 'string' ? p : <FigureText figure={p} />))}</>;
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
      {vm.rows.length > 0
        ? (
          <div class="table-scroll">
            <table class="data" id="amc-table">
              <caption id="amc-caption">{amcCaption(scopeLabel)}</caption>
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
        : <p class="muted" id="amc-empty">{AMC_EMPTY}</p>}
      <p class="muted" id="amc-book"><Line line={amcBookLine(vm)} /></p>
      <p class="muted" id="amc-outside">
        <Line line={amcOutsideLine(vm)} />
      </p>
      {vm.excluded.length > 0
        ? (
          <>
            <h4 id="amc-excluded-title">{AMC_EXCLUDED_TITLE}</h4>
            <ul class="plain-list" id="amc-excluded" aria-labelledby="amc-excluded-title">
              {vm.excluded.map((x) => (
                <li key={x.key} data-key={x.key}>
                  {amcExcludedLine(x, unit).map((p, i) => (i === 0 ? <span class="amc-excluded-label">{p as string}</span>
                    : typeof p === 'string' ? p : <span class={p.display.negative ? 'neg' : undefined}><FigureText figure={p} /></span>))}
                </li>
              ))}
            </ul>
          </>
        )
        : null}
      <NotesFold n={vm.notes.length + (tested ? 2 : 1)}>
        <p class="muted" id="amc-ruling">{AMC_RULING}</p>
        {tested ? <p class="muted" id="amc-exact">{amcExactRule(vm.cap.text!)}</p> : null}
        {vm.notes.length > 0
          ? (
            <ol class="note-list" id="amc-notes">
              {vm.notes.map((n) => <li key={n.id} id={`amc-note-${n.id}`}>{n.text}</li>)}
            </ol>
          )
          : null}
      </NotesFold>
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
      <InsightLine id="amc-insight" text={amcInsight(scope.amc, amcViewOf(scope, review), state.observations.mode)} />
    </Group>
  );
}
