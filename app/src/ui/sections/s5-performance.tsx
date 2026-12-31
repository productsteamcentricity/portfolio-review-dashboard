// Section 5, the performance tables (U-41; M3b, test build 1): one Regular/Direct switch for the section (OD-10), one
// table per bucket captioned with its plan and data date (KI-083, KI-034), rendered from views/performance.ts; then the
// weighted average return of current holdings (E-147), with one coverage footnote per figure; then Portfolio quants
// (C-20a, s5-quants.tsx).

import { useMemo } from 'preact/hooks';
import { Fragment } from 'preact';
import { CioReadingFor } from '../components/cio-reading.tsx'; // W-211
import type { AppState, Store } from '../store.ts';
import type { PerformanceBucketVM, PerformancePlan } from '../../views/performance.ts';
import { buildPerformanceVM } from '../../views/performance.ts';
import { Group } from '../components/group.tsx';
import { PerformanceCells } from '../components/performance-cells.tsx';
import { S5Quants } from './s5-quants.tsx';
import { NotesFold } from '../components/notes-fold.tsx';
import { NOTE_MARK } from '../../views/note-mark.ts';

const PLAN_LABEL: Readonly<Record<PerformancePlan, string>> = { regular: 'Regular plans', direct: 'Direct plans' };

export function S5Performance({ store, state }: { store: Store; state: AppState }) {
  // W-180 (OD-10): the one Regular/Direct switch of Cost, IPS and Performance, the family's (store.ts `cost.plan`)
  const plan: PerformancePlan = state.cost.plan;
  const setPlan = (p: PerformancePlan): void => store.dispatch({ type: 'cost-plan', plan: p });
  const labels = state.review?.labels.clients;
  const vm = useMemo(() => buildPerformanceVM(state.performance, plan, { clientLabels: labels }), [state.performance, plan, labels]);
  if (state.review === null) return null;
  const firstAlt = vm.buckets.find((b) => b.key === 'PMS' || b.key === 'AIF')?.key ?? null;
  return (
    <>
      <Group id="group-performance" title="Performance" note={vm.directAvailable ? PLAN_LABEL[vm.plan] : 'Regular plans'}>
        {vm.directAvailable ? (
          <div class="chips" role="group" aria-label="Plan shown">
            {(['regular', 'direct'] as const).map((p) => (
              <button type="button" key={p} class={`chip-toggle${vm.plan === p ? ' on' : ''}`} aria-pressed={vm.plan === p ? 'true' : 'false'} onClick={() => setPlan(p)}>
                {PLAN_LABEL[p]}
              </button>
            ))}
          </div>
        ) : null}
        {state.performance === null ? <p class="muted">The performance tables could not be computed for this file.</p> : null}
        {vm.empty && state.performance !== null ? <p class="muted">{vm.empty}</p> : null}
        {vm.notes.length ? <ul class="plain-list notes">{vm.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
      </Group>
      {vm.buckets.map((b) => (
        <Fragment key={`${vm.plan}-${b.key}`}>
          {/* W-211 (D257): PMS and AIF, at the top of the first of the two buckets */}
          {b.key === firstAlt ? <CioReadingFor store={store} state={state} page="alternates" /> : null}
          <PerformanceBucket b={b} />
        </Fragment>
      ))}
      {vm.weighted ? (
        <Group id="group-weighted-returns" title={vm.weighted.title}>
          <div class="table-scroll" tabIndex={0} role="region" aria-label={vm.weighted.title}>
            <table class="data weighted-returns">
              <caption class="sr-only">{vm.weighted.title}</caption>
              <thead><tr><th scope="col">Scope</th>{vm.weighted.cols.map((c) => <th scope="col" key={c} class="num">{c}</th>)}</tr></thead>
              <tbody>
                {/* the family row is the first (views/performance.ts); two clients can share a name, so the key is the position */}
                {vm.weighted.rows.map((r, ri) => (
                  <tr key={`w${ri}`} class={ri === 0 ? 'row-total' : 'row-item'}>
                    <th scope="row">{r.name}</th>
                    {r.cells.map((d, i) => <td key={vm.weighted!.cols[i]} class={d.negative ? 'num neg' : 'num'}>{d.text}{d.marker ? <span class="marker">{NOTE_MARK}</span> : null}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <NotesFold n={vm.weighted.notes.length}><ul class="plain-list notes">{vm.weighted.notes.map((n, ni) => <li key={`n${ni}`}>{n}</li>)}</ul></NotesFold>
        </Group>
      ) : null}
      <S5Quants state={state} />
    </>
  );
}

/**
 * One performance bucket: its title, its table and its notes. Hook-free, so a test renders it (D85 (3)). D84 (b), the
 * Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): a bucket with no row draws no
 * table; its title and its notes, which say why no fund is shown, carry it.
 */
export function PerformanceBucket({ b }: { b: PerformanceBucketVM }) {
  return (
    <Group id={`performance-${b.key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} title={b.title}>
      {b.rows.length > 0 ? (
        <div class="table-scroll" tabIndex={0} role="region" aria-label={b.title}>
          <table class="data performance">
            <caption class="sr-only">{b.title}</caption>
            <thead><tr><th scope="col">Scheme</th>{[...b.leadHeads, ...b.cols, ...b.tailHeads].map((c) => <th scope="col" key={c} class="num">{c}</th>)}</tr></thead>
            <tbody>
              {b.rows.map((r, i) => (r.kind === 'group'
                ? <tr key={`g${i}`} class="row-asset"><th scope="rowgroup" colSpan={b.leadHeads.length + b.cols.length + b.tailHeads.length + 1}>{r.name}</th></tr>
                : (
                  <tr key={`r${i}`} class={r.kind === 'bench' ? 'row-bench' : 'row-item'}>
                    <th scope="row">{r.name}{r.kind === 'fund' && r.marker ? <span class="marker">{NOTE_MARK}</span> : null}</th>
                    <PerformanceCells b={b} r={r} />
                  </tr>
                )))}
            </tbody>
          </table>
        </div>
      ) : null}
      <NotesFold n={b.notes.length}><ul class="plain-list notes">{b.notes.map((n, ni) => <li key={`n${ni}`}>{n}</li>)}</ul></NotesFold>
    </Group>
  );
}
