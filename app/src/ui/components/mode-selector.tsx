// The review mode selector of section 3 (A28; parity row U-59; architecture §11): "Portfolio Review Only" is the default and
// on; "Portfolio Review with Rebalancing" is refused, with the checks it fails named (no valid scenario before the analyst's
// plan arrives in M8). Choosing a mode never changes the review; a switch is an audit entry (ui/store.ts switchMode).

import type { ObservationMode } from '../../model/observation.ts';
import { MODE_LABEL, rebalancingRefusal } from '../../views/observations-vm.ts';
import { Group } from './group.tsx';

export function ModeSelector({ mode, onPick }: { mode: ObservationMode; onPick: (m: ObservationMode) => void }) {
  const refusal = rebalancingRefusal();
  return (
    <Group id="group-review-mode" title="Review mode">
      <fieldset class="obs-modes">
        <legend class="sr-only">Review mode</legend>
        <ul class="choices">
          {(['RO', 'RB'] as const).map((m) => (
            <li key={m} class="choice">
              <input
                type="radio" name="review-mode" id={`review-mode-${m}`} value={m} checked={mode === m}
                disabled={m === 'RB' && refusal.length > 0} aria-describedby={m === 'RB' ? 'review-mode-refusal' : undefined}
                onChange={() => onPick(m)}
              />
              <label for={`review-mode-${m}`}>{MODE_LABEL[m]}</label>
            </li>
          ))}
        </ul>
      </fieldset>
      {refusal.length > 0
        ? (
          <div id="review-mode-refusal">
            <p class="field-help">{MODE_LABEL.RB} is not available. The checks it needs (architecture section 11):</p>
            <ul class="gate-reasons">
              {refusal.map((r) => <li key={r.check}>{`${r.check}: ${r.reason}`}</li>)}
            </ul>
          </div>
        )
        : null}
    </Group>
  );
}
