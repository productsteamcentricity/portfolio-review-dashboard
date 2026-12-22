// W-90 (the owner's item 13, 7 Dec 2026: "Top bar, always visible"): the Downloads panel under the review bar. The bar's
// Downloads button opens and closes it on every section; it holds the same two groups section 2 held before (the slide and
// workbook downloads, then the deck picker and its downloads), drawn by the same components with the same ids, so every
// download is reachable from every section. It computes nothing: what is allowed and every refusal stay the store's.
//
// Defaults awaiting the owner (his ruling names a Downloads control in the top bar, nothing more): the panel sits in the
// page flow under the bar, inside the pinned block (shell.css .top-bar), with its own scroll; it stays mounted while closed
// (hidden), so a saved or refused message and the picks survive a close; it stays open across a section change.

import { exportGateOf, rbChecksOf, type AppState, type Store } from '../store.ts';
import { MODE_LABEL } from '../../views/observations-vm.ts';
import { Group } from './group.tsx';
import { Downloads } from './downloads.tsx';
import { DeckPicker } from './deck-picker.tsx'; // A31 (M9a, W-7): the deck picker and the deck downloads
import { SectionBoundary } from './error-card.tsx'; // U-56 (M13)
import { PICKER_TITLE } from '../../views/deck-picker-vm.ts';

/** The panel's region in the error card and the downloads' reason: not a numbered section (views/error-card.ts, n null). */
export const DOWNLOADS_REGION = Object.freeze({ id: 'downloads', n: null, title: 'Downloads panel' });

/** Section 3's review mode, offered beside the downloads it decides about: the same action, the same refusal. */
function ReviewKind({ store, state }: { store: Store; state: AppState }) {
  const mode = state.observations.mode;
  const refusal = rbChecksOf(state);
  return (
    <fieldset class="download-mode">
      <legend>Review</legend>
      {(['RO', 'RB'] as const).map((m) => (
        <label key={m}>
          <input type="radio" name="download-review-mode" id={`download-mode-${m}`} checked={mode === m}
            disabled={m === 'RB' && refusal.length > 0 && mode !== 'RB'} onChange={() => store.dispatch({ type: 'review-mode', mode: m })} />
          {' '}{MODE_LABEL[m]}
        </label>
      ))}
      {refusal.length > 0 ? <span class="deck-note">{mode === 'RB' ? 'The plan of section 6 is not complete, so it is not in the files.' : 'With Rebalancing opens once section 6 holds a complete plan.'}</span> : null}
    </fieldset>
  );
}

/** The panel's content: the downloads, then (with a review) the deck picker. Inside the panel's own error boundary. */
export function DownloadsContent({ store, state, open = true }: { store: Store; state: AppState; open?: boolean }) {
  const { vm, review } = state;
  const picker = vm && review ? (
    <Group id="group-presentation" title={PICKER_TITLE} note={vm.meta.previewMarker || undefined}>
      <ReviewKind store={store} state={state} />
      <DeckPicker store={store} state={state} open={open} />
    </Group>
  ) : null;
  return (
    <>
      {picker}
      <Group id="group-downloads" title="Workbook and single slide">
        {/* keyed by the review, as a section is (App.tsx resetToken): a refusal of the last family's files never stays */}
        <Downloads key={state.reviewSerial} gate={exportGateOf(state)} vm={vm} busy={state.busy}
          onDeck={() => store.exportDeck()} onWorkbook={() => store.exportWorkbook()} />
      </Group>
    </>
  );
}

export function DownloadsPanel({ store, state, open, panelRef, onEscape }: {
  store: Store;
  state: AppState;
  open: boolean;
  panelRef?: { current: HTMLDivElement | null };
  /** Escape inside the panel: the caller closes it (not while a file is prepared) and puts focus on the bar's button. */
  onEscape: () => void;
}) {
  return (
    <div id="downloads-panel" class="downloads-panel" role="region" aria-label="Downloads" tabIndex={-1} hidden={!open}
      ref={panelRef} onKeyDown={(e) => { if (e.key === 'Escape') onEscape(); }}>
      <SectionBoundary section={DOWNLOADS_REGION} resetToken={state.reviewSerial}
        onError={(error) => store.dispatch({ type: 'section-error', error })}
        onShown={(sectionId) => store.dispatch({ type: 'section-shown', sectionId })}>
        <DownloadsContent store={store} state={state} open={open} />
      </SectionBoundary>
    </div>
  );
}
