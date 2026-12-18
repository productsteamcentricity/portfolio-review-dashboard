// The review bar: a slim row at the top of the section area, under the tabs, on every section (R4): the logo, the
// family label and the as-on date of the review on screen (KI-020: a new logo shows here at once), and the base file
// read; a refused file is never named ("Base file refused", N12). No heading, no link and no "panel" class, so the
// section's own heading stays the first one (D-037 spike gates) while the Downloads panel is closed; while it is open, the
// panel's group headings come first. M10 (W-45): the MF Screener data pack's status line, the
// §6.9 "sidebar" line (the new app has no sidebar, D-037), from views/screener-slot.ts. W-90 (the owner's item 13, "Top bar,
// always visible"): the Downloads button at the end of the bar opens and closes the Downloads panel under it (App.tsx); it is
// never disabled (the panel says why a file is not available) and is busy while a file is prepared. A disclosure button
// (aria-expanded, aria-controls): the first in app/src; Escape is handled on the button and the panel only, never on the page.

import type { AppState } from '../store.ts';
import { reviewBar } from '../store.ts';
import { barFileStatus } from '../upload-slot.ts';
import { Chip } from './group.tsx';
import { screenerStatusLine } from '../../views/screener-slot.ts';
import { logoOnLight } from '../../views/logo.ts';

export type DownloadsToggle = {
  open: boolean;
  onToggle: () => void;
  /** Escape on the button: the caller closes the panel unless a file is being prepared. */
  onEscape: () => void;
  buttonRef?: { current: HTMLButtonElement | null };
};

export function ReviewBar({ state, downloads }: { state: AppState; downloads?: DownloadsToggle }) {
  const bar = reviewBar(state);
  const pack = screenerStatusLine(state.screener);
  return (
    <div class="review-bar" role="group" aria-label="Review on screen">
      {bar.logo ? <img class="review-logo" src={logoOnLight(bar.logo)} alt={`Logo: ${bar.logo.label}`} /> : null}
      <span class="review-family">{bar.familyLabel}</span>
      {bar.asOnText
        ? <span class="review-item">As on <strong>{bar.asOnText}</strong></span>
        : <Chip tone="warn">As-on date not set</Chip>}
      <span class="review-item review-file">
        {bar.fileName ? <>Base file <strong>{bar.fileName}</strong></> : (barFileStatus(state.upload) ?? 'No base file loaded')}
      </span>
      <span class="review-item review-screener" id="review-screener-status">
        {pack.text}{pack.status ? <>, <strong>{pack.status}</strong></> : null}
      </span>
      {downloads ? (
        <button type="button" id="top-downloads" class="btn top-downloads" ref={downloads.buttonRef}
          aria-expanded={downloads.open ? 'true' : 'false'} aria-controls="downloads-panel"
          aria-busy={state.busy !== null ? 'true' : undefined}
          onClick={downloads.onToggle} onKeyDown={(e) => { if (e.key === 'Escape') downloads.onEscape(); }}>
          Downloads
        </button>
      ) : null}
    </div>
  );
}
