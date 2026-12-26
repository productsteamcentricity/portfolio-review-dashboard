// Section 2's IPS Profile compliance (W-180; parity row U-17, slide C-12), the live page's IPS tab: the profile choice and
// every row with its band, the portfolio's actual and its status. The live tab has no editable band, so none is added.
// The Regular/Direct switch is the one of Cost, IPS and Performance (OD-10, store.ts `cost.plan`): it moves the Portfolio
// Cost row here and the other two places.
// CR-0025: the profile is one of three (Conservative, Balanced, Growth, data/owner/model-portfolios.json), and the "Adjust"
// fold lets the analyst overwrite any band and any category target for this family: each value typed is marked as the
// analyst's own with the profile's value beside it and a "Reset to profile" control. Below the IPS table, the category
// allocation against the model (or one line saying it is not loaded).

import { useMemo } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { readBlock } from '../../data/refdata.ts';
import type { CostPlan } from '../../engine/cost.ts';
import { PLAN_WORD } from '../../views/cost-vm.ts';
import { ALLOCATION_TITLE, allocationStatus, IPS_COLS, IPS_EMPTY, IPS_TITLE, ipsVMOf, type AllocationVM, type IpsVM } from '../../views/ips-vm.ts';
import { categoryText, IPS_LIMIT_CEILING, limitProblem, type Band, type CategoryId, type CategoryTarget } from '../../engine/ips-profiles.ts';
import { UNIT_WORD, type IpsKey } from '../../engine/ips-rows.ts';
import { IPS_ROWS } from '../../engine/ips.ts';
import { Group } from './group.tsx';
import { ProfileSelect } from './review-choices.tsx'; // CR-0037
import { NO_PROFILE_LINE, type ProfileChoice } from '../../views/profile-choice.ts';
import { NotesFold } from './notes-fold.tsx';

export function IpsSection({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  const lt = state.lookthrough.result;
  const vm = useMemo(() => (review === null || state.ipsProfile === null ? null : ipsVMOf({ review, lookthrough: lt, choice: state.cost, erTable: readBlock('MF_ER_TABLE'), profile: state.ipsProfile, overrides: state.ipsAdjust.overrides })),
    [review, lt, state.cost, state.ipsProfile, state.ipsAdjust.overrides]);
  const pickProfile = (profile: ProfileChoice): void => store.dispatch({ type: 'ips-profile', profile });
  if (review !== null && state.ipsProfile === null) return <IpsNoProfile onPick={pickProfile} notice={state.ipsAdjust.notice} />;
  if (vm === null) return <Group id="group-ips" title={IPS_TITLE}><p class="muted">{IPS_EMPTY}</p></Group>;
  return <IpsBlock vm={vm} notice={state.ipsAdjust.notice} on={{
    profile: pickProfile,
    plan: (plan) => store.dispatch({ type: 'cost-plan', plan }),
    limit: (key, band) => store.dispatch({ type: 'ips-limit', key, band }),
    category: (id, value) => store.dispatch({ type: 'ips-category', id, value }),
    reset: () => store.dispatch({ type: 'ips-reset' }),
  }} />;
}

export type IpsHandlers = {
  /** CR-0037: null takes the choice back. */
  profile(i: ProfileChoice): void; plan(p: CostPlan): void;
  /** CR-0025: the analyst's own band (null: the profile's), own category target (null: the profile's), every value reset. */
  limit?(key: IpsKey, band: Band | null): void; category?(id: CategoryId, value: CategoryTarget | null): void; reset?(): void;
};

/** A number typed in a box, or null when blank or not a number. */
const typed = (e: Event): number | null => { const t = (e.currentTarget as HTMLInputElement).value.trim(); const n = t === '' ? NaN : Number(t); return Number.isFinite(n) ? n : null; };
export const OWN = "analyst's own";
export const RESET_TO_PROFILE = 'Reset to profile';
/** The highest max each unit's box offers (engine/ips-profiles.ts IPS_LIMIT_CEILING). */
const TOP = { pct: IPS_LIMIT_CEILING.pct, yrs: IPS_LIMIT_CEILING.yrs, bps: IPS_LIMIT_CEILING.bpsMax } as const;

/** CR-0025: the "Adjust" fold: every band and every category target, each box the value in use. Hook-free. */
export function IpsAdjust({ vm, on }: { vm: IpsVM; on: IpsHandlers }) {
  const r = vm.resolved;
  // W-220: a value the check refuses is not sent; the box shows limitProblem's reason in the browser's own message
  const offer = (e: Event, k: IpsKey, b: Band): void => {
    const box = e.currentTarget as HTMLInputElement;
    const why = limitProblem(k, b);
    box.setCustomValidity?.(why ?? '');
    if (why === null) on.limit?.(k, b); else box.reportValidity?.();
  };
  return (
    <details class="ips-adjust" id="ips-adjust">
      <summary>Adjust the {r.name} profile for this family{r.adjusted ? ` (${r.changes.length} changed)` : ''}</summary>
      <p class="muted">A value typed here is this family's only: it is marked as the analyst's own, with the profile's value beside it. A new base file starts again from the profile.</p>
      <p><button type="button" class="btn btn-small" id="ips-reset-all" disabled={!r.adjusted} onClick={() => on.reset?.()}>Reset everything to the profile</button></p>
      <div class="table-scroll" tabIndex={0} role="region" aria-label="IPS limits for this family">
        <table class="data ips-adjust-table">
          <caption>IPS limits</caption>
          <thead><tr><th scope="col">Particulars</th><th scope="col">Profile</th><th scope="col">Min</th><th scope="col">Max</th><th scope="col">Unit</th><th scope="col">Own</th></tr></thead>
          <tbody>
            {IPS_ROWS.map((row) => {
              const k = row[4]; const lim = r.limits[k];
              return (
                <tr key={k} data-ips-limit={k} class={lim.own ? 'ips-own' : undefined}>
                  <th scope="row">{row[2]}</th>
                  <td class="num">{lim.profileBand}</td>
                  <td class="num">{lim.unit === 'bps' ? '0' : <input type="number" class="ips-num" id={`ips-min-${k}`} min="0" step="any" value={String(lim.min)} aria-label={`${row[2]} min`}
                    onChange={(e) => { const v = typed(e); if (v !== null) offer(e, k, { min: v, max: lim.max }); }} />}</td>
                  <td class="num"><input type="number" class="ips-num" id={`ips-max-${k}`} min={lim.unit === 'bps' ? String(IPS_LIMIT_CEILING.bpsMin) : '0'} max={String(TOP[lim.unit])} step={lim.unit === 'bps' ? '1' : 'any'} value={String(lim.max)} aria-label={`${row[2]} max`}
                    onChange={(e) => { const v = typed(e); if (v !== null) offer(e, k, { min: lim.min, max: v }); }} /></td>
                  <td>{UNIT_WORD[lim.unit]}</td>
                  <td>{lim.own ? <span>{OWN} <button type="button" class="btn btn-small" onClick={() => on.limit?.(k, null)}>{RESET_TO_PROFILE}</button></span> : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div class="table-scroll" tabIndex={0} role="region" aria-label="Category targets for this family">
        <table class="data ips-adjust-table">
          <caption>Category targets (percent of the book){r.profileAllocationLoaded ? '' : ': the profile has none loaded yet'}</caption>
          <thead><tr><th scope="col">Category</th><th scope="col">Profile</th><th scope="col">Target</th><th scope="col">Min</th><th scope="col">Max</th><th scope="col">Own</th></tr></thead>
          <tbody>
            {r.categories.map((c) => {
              const v = c.value;
              const put = (field: 'target' | 'min' | 'max', x: number | null): void => {
                const base: CategoryTarget = v ?? { target: NaN, min: null, max: null };
                const next = { ...base, [field]: x } as CategoryTarget;
                if (field === 'target' && x === null) { on.category?.(c.id, null); return; }
                if (Number.isFinite(next.target)) on.category?.(c.id, next);
              };
              return (
                <tr key={c.id} data-ips-category={c.id} class={c.own ? 'ips-own' : undefined}>
                  <th scope="row">{c.label}</th>
                  <td class="num">{categoryText(c.profileValue)}</td>
                  {(['target', 'min', 'max'] as const).map((f) => (
                    <td class="num" key={f}><input type="number" class="ips-num" id={`ips-cat-${f}-${c.id}`} min="0" max="100" step="any" value={v && v[f] !== null ? String(v[f]) : ''} placeholder="not set"
                      aria-label={`${c.label} ${f}`} disabled={f !== 'target' && !v} onChange={(e) => put(f, typed(e))} /></td>
                  ))}
                  <td>{c.own ? <span>{OWN} <button type="button" class="btn btn-small" onClick={() => on.category?.(c.id, null)}>{RESET_TO_PROFILE}</button></span> : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** CR-0025 step 4: the category allocation against the model, or the one line that says it is not loaded. Hook-free. */
export function AllocationBlock({ a }: { a: AllocationVM }) {
  if (!a.shown) return <p class="muted" id="ips-allocation-line">{a.line}</p>;
  return (
    <div id="ips-allocation">
      <div class="table-scroll" tabIndex={0} role="region" aria-label={ALLOCATION_TITLE}>
        <table class="data ips">
          <caption>{ALLOCATION_TITLE}</caption>
          <thead><tr>{a.cols.map((c) => <th scope="col" key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {a.rows.map((r) => (
              <tr key={r.id} data-ips-category={r.id}>
                <th scope="row">{r.label}</th>
                <td class="num" title={r.why ?? undefined}>{r.actual}</td>
                <td class="num">{r.target}{r.own ? <span class="ips-own-mark"> ({OWN}; profile {r.profileTarget})</span> : null}</td>
                <td class="num">{r.range}</td>
                <td class="num">{r.diffBps}</td>
                <td class="num">{r.diffMoney}</td>
                <td class={`num${r.state === 'within' ? ' ips-within' : r.state === 'breach' ? ' ips-breach' : ''}`}>{allocationStatus(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul class="plain-list notes">{a.notes.map((s) => <li key={s}>{s}</li>)}</ul>
    </div>
  );
}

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

/** CR-0037: no profile chosen: the choice alone, no band, actual or status. Hook-free. */
export function IpsNoProfile({ onPick, notice = null }: { onPick(i: ProfileChoice): void; notice?: string | null }) {
  return (
    <Group id="group-ips" title={IPS_TITLE}>
      <p>
        <label class="field-label" for="ips-profile">Profile:</label>{' '}
        <ProfileSelect id="ips-profile" value={null} onPick={onPick} describedBy="ips-no-profile" />
      </p>
      {notice ? <p class="muted" id="ips-reset-notice" role="status">{notice}</p> : null}
      <p class="muted" id="ips-no-profile">{NO_PROFILE_LINE}</p>
    </Group>
  );
}

/** The IPS group. Hook-free, so a test renders it. */
export function IpsBlock({ vm, on, notice = null }: { vm: IpsVM; on: IpsHandlers; notice?: string | null }) {
  return (
    <Group id="group-ips" title={IPS_TITLE} note={`${vm.label}, ${PLAN_WORD[vm.plan]} plan`}>
      <p>
        <label class="field-label" for="ips-profile">Profile:</label>{' '}
        <ProfileSelect id="ips-profile" value={vm.profile} onPick={on.profile} />
      </p>
      {notice ? <p class="muted" id="ips-reset-notice" role="status">{notice}</p> : null}
      <PlanSwitch plan={vm.plan} on={on.plan} />
      <IpsAdjust vm={vm} on={on} />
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
                <td class="num">{r.band}{r.own ? <span class="ips-own-mark"> ({OWN}; profile {r.profileBand})</span> : null}</td>
                <td class="num" title={r.why ?? undefined}>{r.actual}</td>
                <td class={`num${r.state === 'within' ? ' ips-within' : r.state === 'breach' ? ' ips-breach' : ''}`}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {vm.unsplit === null ? null : <p class="muted ips-unsplit">{vm.unsplit}</p>}
      {vm.unclassed === null ? null : <p class="muted ips-unclassed">{vm.unclassed}</p>}
      {vm.arbitrage === null ? null : <p class="muted ips-arbitrage">{vm.arbitrage}</p>}
      {vm.allocation ? <AllocationBlock a={vm.allocation} /> : null}
      <NotesFold n={vm.notes.length}><ul class="plain-list notes">{vm.notes.map((s) => <li key={s}>{s}</li>)}</ul></NotesFold>
    </Group>
  );
}
