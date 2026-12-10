// W-90 (the owner's item 13, 7 Dec 2026: "Top bar, always visible"): the Downloads panel under the review bar. The bar's
// Downloads button opens and closes it on every section; it holds the same two groups section 2 held before (the slide and
// workbook downloads, then the deck picker and its downloads), drawn by the same components with the same ids, so every
// download is reachable from every section. It computes nothing: what is allowed and every refusal stay the store's.
//
// Defaults awaiting the owner (his ruling names a Downloads control in the top bar, nothing more): the panel sits in the
// page flow under the bar, inside the pinned block (shell.css .top-bar), with its own scroll; it stays mounted while closed
// (hidden), so a saved or refused message and the picks survive a close; it stays open across a section change.

import { exportGateOf, type AppState, type Store } from '../store.ts';
import { Group } from './group.tsx';
import { Downloads } from './downloads.tsx';
import { DeckPicker } from './deck-picker.tsx'; // A31 (M9a, W-7): the deck picker and the deck downloads
import { SectionBoundary } from './error-card.tsx'; // U-56 (M13)
import { PICKER_PLACE_NOTE, PICKER_TITLE } from '../../views/deck-picker-vm.ts';

/** The panel's region in the error card and the downloads' reason: not a numbered section (views/error-card.ts, n null). */
export const DOWNLOADS_REGION = Object.freeze({ id: 'downloads', n: null, title: 'Downloads panel' });

/** The panel's content: the downloads, then (with a review) the deck picker. Inside the panel's own error boundary. */
export function DownloadsContent({ store, state }: { store: Store; state: AppState }) {
  const { vm, review } = state;
  return (
    <>
      <Group id="group-downloads" title="Downloads" note={vm?.meta.previewMarker ?? undefined}>
        {/* keyed by the review, as a section is (App.tsx resetToken): a refusal of the last family's files never stays */}
        <Downloads key={state.reviewSerial} gate={exportGateOf(state)} vm={vm} busy={state.busy}
          onDeck={() => store.exportDeck()} onWorkbook={() => store.exportWorkbook()} />
      </Group>
      {vm && review ? (
        <Group id="group-presentation" title={PICKER_TITLE} note={PICKER_PLACE_NOTE}>
          <DeckPicker store={store} state={state} />
        </Group>
      ) : null}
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
        <DownloadsContent store={store} state={state} />
      </SectionBoundary>
    </div>
  );
}
