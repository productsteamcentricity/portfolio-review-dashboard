// Section 9, Annexure: the Portfolio Cost (W-175; parity row U-27, slide C-25), the live page's Cost tab. The plan switch,
// the distributor filter that re-bases the weights and tiles, and every scheme's ratio editable in place (a value in bps;
// double-click or clear to reset). The choices are the family's (OD-10, store.ts `cost`) and the C-25 slide follows them.

import { useMemo } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { readBlock } from '../../data/refdata.ts';
import { portfolioCost, type CostPlan } from '../../engine/cost.ts';
import { ALL_DISTRIBUTORS, buildCostVM, COST_COLS, COST_TITLE, EDIT_HINT, PLAN_WORD, REBASED, type CostVM } from '../../views/cost-vm.ts';
import { MISSING_MARKER } from '../../config/formats.ts';
import { Group } from '../components/group.tsx';
import { NotesFold } from '../components/notes-fold.tsx';
import { CioReadingFor } from '../components/cio-reading.tsx'; // W-211
import { CioStage3For } from '../components/cio-stage3.tsx'; // W-232

export const ANNEXURE_EMPTY = 'Upload a base file to view Portfolio Cost.';

export function S9Annexure({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  const vm = useMemo(() => (review === null ? null : buildCostVM(portfolioCost(review.holdings, state.cost, readBlock('MF_ER_TABLE')))), [review, state.cost]);
  if (vm === null) return <div class="empty-state"><p class="empty-lead">{ANNEXURE_EMPTY}</p></div>;
  return <><CioReadingFor store={store} state={state} page="cost" picker /><CostBlock vm={vm} on={{
    plan: (plan) => store.dispatch({ type: 'cost-plan', plan }),
    distributor: (name) => store.dispatch({ type: 'cost-distributor', name }),
    er: (name, bps) => store.dispatch({ type: 'cost-er', name, bps }),
  }} /><CioStage3For store={store} state={state} page="methodology" /></>; // W-211 (D257): Cost efficiency, at the top of the Portfolio Cost; W-232: Data and methodology, last
}

export type CostHandlers = { plan(p: CostPlan): void; distributor(name: string | null): void; er(name: string, bps: number | null): void };

/** The Portfolio Cost group. Hook-free, so a test renders it. */
export function CostBlock({ vm, on }: { vm: CostVM; on: CostHandlers }) {
  const commit = (name: string, text: string): void => {
    const v = parseFloat(text);
    on.er(name, Number.isFinite(v) && v >= 0 ? v : null);
  };
  return (
    <Group id="group-cost" title={COST_TITLE} note={`${PLAN_WORD[vm.plan]} plan${vm.distributor ? `, ${vm.distributor}` : ''}`}>
      <div class="chips" role="group" aria-label="Plan">
        {(['regular', 'direct'] as const).map((p) => (
          <button type="button" key={p} class={`chip-toggle${vm.plan === p ? ' on' : ''}`} aria-pressed={vm.plan === p ? 'true' : 'false'} onClick={() => on.plan(p)}>{PLAN_WORD[p]}</button>
        ))}
      </div>
      {vm.distributors.length ? (
        <p>
          <label class="field-label" for="cost-distributor">Distributor</label>{' '}
          <select id="cost-distributor" value={vm.distributor ?? ''} onChange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; on.distributor(v === '' ? null : v); }}>
            <option value="">{ALL_DISTRIBUTORS}</option>
            {vm.distributors.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          {vm.distributor ? <> <strong id="cost-rebased">{REBASED}</strong></> : null}
        </p>
      ) : null}
      <p class="muted">{EDIT_HINT}</p>
      <ul class="ledger" aria-label="Portfolio cost figures">
        {vm.kpis.map((k) => (
          <li class="ledger-cell" key={k.id} data-kpi={k.id}><span class="ledger-label">{k.label}</span><span class="ledger-value">{k.text}</span></li>
        ))}
      </ul>
      <div class="table-scroll" tabIndex={0} role="region" aria-label="Portfolio cost by instrument">
        <table class="data cost">
          <caption>Portfolio cost by instrument</caption>
          <thead><tr>{COST_COLS.map((c, i) => <th scope="col" key={c} class={i < 2 ? undefined : 'num'}>{c}</th>)}</tr></thead>
          <tbody>
            {vm.rows.map((r, ri) => r.kind === 'group' ? (
              <tr key={`g${ri}`} class="row-group"><th scope="rowgroup" colSpan={6}>{r.label}</th></tr>
            ) : r.kind === 'scheme' ? (
              <tr key={`s${ri}`} class="row-item" data-scheme={r.name}>
                <th scope="row">{r.name}</th>
                <td class="muted">{r.category}</td>
                <td class="num">{r.cmv}</td>
                <td class="num">{r.weight}</td>
                <td class="num">
                  <input type="number" step="0.1" min="0" class="cost-er" aria-label={`Expense ratio of ${r.name} in bps`}
                    value={r.missing ? '' : r.erBps} placeholder={MISSING_MARKER} data-edited={r.edited ? 'true' : undefined}
                    title="Enter the ratio in bps. Double-click to reset."
                    onChange={(e) => commit(r.name, (e.currentTarget as HTMLInputElement).value)}
                    onDblClick={() => on.er(r.name, null)} />
                </td>
                <td class="num">{r.contribution}</td>
              </tr>
            ) : (
              <tr key={`t${ri}`} class="row-total">
                <th scope="row" colSpan={2}>{r.label}</th>
                <td class="num">{r.cmv}</td><td class="num">{r.weight}</td><td class="num">{r.erBps}</td><td class="num">{r.contribution}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <NotesFold n={vm.notes.length}><ul class="plain-list notes">{vm.notes.map((s) => <li key={s}>{s}</li>)}</ul></NotesFold>
    </Group>
  );
}
