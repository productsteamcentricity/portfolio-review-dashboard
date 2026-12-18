// The downloads of the asset allocation slide and the overview workbook, in the Downloads panel under the review bar (W-90;
// section 2 until then). Not available (aria-disabled), with the gate's reasons beside them, until the review may be
// exported (D-039 point 9): no Blocking result open, every High result acknowledged. While a file is prepared both are
// busy and keep the focus (L13). Without a review (vm null) both are not available and the gate's reason says why.

import { useState } from 'preact/hooks';
import type { ReviewGate } from '../../model/review.ts';
import type { OverviewVM } from '../../views/overview-vm.ts';
import { deckFileName, workbookFileName } from '../../views/labels.ts';

export function Downloads({ gate, vm, busy, onDeck, onWorkbook }: {
  gate: ReviewGate;
  vm: OverviewVM | null;
  busy: 'pptx' | 'xlsx' | null;
  onDeck: () => Promise<void>;
  onWorkbook: () => Promise<void>;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  // W-90: no view-model, no file name and nothing to export (exportGateOf reads the review only).
  const allowed = gate.canExport && vm !== null;
  const disabled = !allowed || busy !== null;
  // aria-disabled, not disabled: a button keeps the focus while its file is prepared (L13); a click on a button that
  // is not available, or while a file is being prepared, does nothing.
  const run = (fn: () => Promise<void>) => {
    if (disabled) return;
    setProblem(null);
    fn().catch((err: unknown) => setProblem(err instanceof Error ? err.message : String(err)));
  };
  return (
    <>
      <div class="actions">
        <button type="button" id="download-deck" class="btn" aria-disabled={disabled ? 'true' : undefined}
          aria-busy={busy === 'pptx' ? 'true' : undefined} aria-describedby="downloads-gate"
          onClick={() => run(onDeck)}>
          {busy === 'pptx' ? 'Preparing the slide' : 'Download the asset allocation slide (PowerPoint)'}
        </button>
        <button type="button" id="download-workbook" class="btn" aria-disabled={disabled ? 'true' : undefined}
          aria-busy={busy === 'xlsx' ? 'true' : undefined} aria-describedby="downloads-gate"
          onClick={() => run(onWorkbook)}>
          {busy === 'xlsx' ? 'Preparing the workbook' : 'Download the workbook (Excel)'}
        </button>
      </div>
      <div id="downloads-gate">
        {allowed && vm !== null ? (
          <p class="gate-reason">Files: {deckFileName(vm)} and {workbookFileName(vm)}.</p>
        ) : (
          <>
            <p class="gate-reason">Exports are blocked until these are resolved:</p>
            <ul class="gate-reasons">
              {gate.reasons.map((r, i) => <li key={`${i}:${r}`}>{r}</li>)}
            </ul>
          </>
        )}
      </div>
      {problem ? <p class="field-error" role="alert">{problem}</p> : null}
    </>
  );
}
