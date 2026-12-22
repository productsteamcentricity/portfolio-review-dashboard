// Section 2's IPS Profile compliance (W-180; parity row U-17, slide C-12), the live page's IPS tab: the profile choice and
// every row with its band, the portfolio's actual and its status. The live tab has no editable band, so none is added.
// The Regular/Direct switch is the one of Cost, IPS and Performance (OD-10, store.ts `cost.plan`): it moves the Portfolio
// Cost row here and the other two places.

import { useMemo } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { readBlock } from '../../data/refdata.ts';
import type { CostPlan } from '../../engine/cost.ts';
import { PLAN_WORD } from '../../views/cost-vm.ts';
import { IPS_COLS, IPS_EMPTY, IPS_TITLE, ipsVMOf, type IpsVM } from '../../views/ips-vm.ts';
import { Group } from './group.tsx';
import { NotesFold } from './notes-fold.tsx';

export function IpsSection({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  const lt = state.lookthrough.result;
  const vm = useMemo(() => (review === null ? null : ipsVMOf({ review, lookthrough: lt, choice: state.cost, erTable: readBlock('MF_ER_TABLE'), profile: state.ipsProfile })),
    [review, lt, state.cost, state.ipsProfile]);
  if (vm === null) return <Group id="group-ips" title={IPS_TITLE}><p class="muted">{IPS_EMPTY}</p></Group>;
  return <IpsBlock vm={vm} on={{
    profile: (profile) => store.dispatch({ type: 'ips-profile', profile }),
    plan: (plan) => store.dispatch({ type: 'cost-plan', plan }),
  }} />;
}

export type IpsHandlers = { profile(i: number): void; plan(p: CostPlan): void };

/** The Regular/Direct switch of Cost, IPS and Performance (OD-10). Hook-free. */
export function PlanSwitch({ plan, on, label = 'Plan' }: { plan: CostPlan; on(p: CostPlan): void; label?: string }) {
  return (
    <div class="chips" role="group" aria-label={label}>
      {(['regular', 'direct'] as const).map((p) => (
        <button type="button" key={p} class={`chip-toggle${plan === p ? ' on' : ''}`} aria-pressed={plan === p ? 'true' : 'false'} onClick={() => on(p)}>{PLAN_WORD[p]}</button>
      ))}
    </div>
  );
}

/** The IPS group. Hook-free, so a test renders it. */
export function IpsBlock({ vm, on }: { vm: IpsVM; on: IpsHandlers }) {
  return (
    <Group id="group-ips" title={IPS_TITLE} note={`${vm.profiles[vm.profile]}, ${PLAN_WORD[vm.plan]} plan`}>
      <p>
        <label class="field-label" for="ips-profile">Profile:</label>{' '}
        <select id="ips-profile" value={String(vm.profile)} onChange={(e) => on.profile(parseInt((e.currentTarget as HTMLSelectElement).value, 10))}>
          {vm.profiles.map((p, i) => <option key={p} value={String(i)}>{p}</option>)}
        </select>
      </p>
      <PlanSwitch plan={vm.plan} on={on.plan} />
      <div class="table-scroll" tabIndex={0} role="region" aria-label={IPS_TITLE}>
        <table class="data ips">
          <caption>{vm.header}</caption>
          <thead><tr>{IPS_COLS.map((c) => <th scope="col" key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {vm.rows.map((r) => (
              <tr key={r.key} data-ips={r.key} class={r.sectionSpan > 0 ? 'ips-newsec' : undefined}>
                {r.sectionSpan > 0 ? <th scope="rowgroup" rowSpan={r.sectionSpan}>{r.section}</th> : null}
                {r.subSpan > 0 ? <td rowSpan={r.subSpan}>{r.sub}</td> : null}
                <th scope="row">{r.particulars}</th>
                <td class="num">{r.band}</td>
                <td class="num" title={r.why ?? undefined}>{r.actual}</td>
                <td class={`num${r.state === 'within' ? ' ips-within' : r.state === 'breach' ? ' ips-breach' : ''}`}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {vm.unsplit === null ? null : <p class="muted ips-unsplit">{vm.unsplit}</p>}
      {vm.unclassed === null ? null : <p class="muted ips-unclassed">{vm.unclassed}</p>}
      <NotesFold n={vm.notes.length}><ul class="plain-list notes">{vm.notes.map((s) => <li key={s}>{s}</li>)}</ul></NotesFold>
    </Group>
  );
}
