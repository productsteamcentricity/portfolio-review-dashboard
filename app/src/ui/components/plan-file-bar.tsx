// CR-0073 (W-301): "Save plan" and "Load plan" in section 6. The page keeps client data in its memory only, so the plan is saved to a file
// on the analyst's own computer, on a click, and read back from it (views/plan-file.ts). The plan on the screen is replaced only after a
// question, asked in the page with the rows that cannot be loaded named under it, before the answer. Hookless: the state is the
// section's (sections/s6-rebalancing.tsx).

import { PF } from '../../views/plan-file.ts';

/** What the bar shows: whether there is a plan to save; the question, if one is open; what the last file came to, with a line for each thing. */
export type PlanFileVM = { canSave: boolean; ask: string | null; said: string | null; bad: boolean; lines: readonly string[] };
export type PlanFileFns = {
  onSavePlan: () => void;
  /** The file chosen; the input is emptied, so that the same file can be chosen again. */
  onPlanFile: (input: HTMLInputElement) => void;
  onReplacePlan: () => void;
  onKeepPlan: () => void;
};

/** "Load plan" opens the file choice of the input beside it, which is never seen, named or reached itself. */
const chooseFile = (ev: Event): void => {
  const input = (ev.currentTarget as HTMLElement).ownerDocument.getElementById('ws-plan-file');
  if (input) (input as HTMLInputElement).click();
};

export function PlanFileBar({ vm, fns }: { vm: PlanFileVM; fns: PlanFileFns }) {
  return (
    <div class="ws-file" role="group" aria-label={PF.group} onKeyDown={(e) => { if (e.key === 'Escape' && vm.ask !== null) fns.onKeepPlan(); }}>
      <div class="actions">
        <button type="button" class="btn btn-small" id="ws-save-plan" disabled={!vm.canSave} aria-describedby="ws-file-help" onClick={() => fns.onSavePlan()}>{PF.save}</button>
        <button type="button" class="btn btn-small" id="ws-load-plan" aria-describedby="ws-file-help" onClick={chooseFile}>{PF.load}</button>
        <input type="file" hidden id="ws-plan-file" accept=".json,application/json" onChange={(ev) => fns.onPlanFile(ev.currentTarget as HTMLInputElement)} />
      </div>
      <p class="field-help" id="ws-file-help">{PF.help}</p>
      <div role="status" id="ws-file-status">
        {vm.said !== null ? <p class={vm.bad ? 'field-error' : 'ws-line'} id="ws-file-said">{vm.said}</p> : null}
        {vm.ask !== null ? <p class="ws-line" id="ws-file-ask" tabIndex={-1}>{vm.ask}</p> : null}
        {vm.lines.length > 0 ? <ul class="plain-list" id="ws-file-lines">{vm.lines.map((t, i) => <li key={i}>{t}</li>)}</ul> : null}
      </div>
      {vm.ask !== null
        ? (
          <div class="actions" role="group" aria-labelledby="ws-file-ask">
            <button type="button" class="btn btn-small btn-primary" id="ws-file-replace" onClick={() => fns.onReplacePlan()}>{PF.replace}</button>
            <button type="button" class="btn btn-small" id="ws-file-keep" onClick={() => fns.onKeepPlan()}>{PF.keep}</button>
          </div>
        )
        : null}
    </div>
  );
}
