// The review bar: a slim row at the top of the section area, under the tabs, on every section (R4): the logo, the
// family label and the as-on date of the review on screen (KI-020: a new logo shows here at once), and the base file
// read; a refused file is never named ("Base file refused", N12). No heading, no link and no "panel" class, so the
// section's own heading stays the first one (D-037 spike gates). M10 (W-45): the MF Screener data pack's status line, the
// §6.9 "sidebar" line (the new app has no sidebar, D-037), from views/screener-slot.ts.

import type { AppState } from '../store.ts';
import { reviewBar } from '../store.ts';
import { barFileStatus } from '../upload-slot.ts';
import { Chip } from './group.tsx';
import { screenerStatusLine } from '../../views/screener-slot.ts';

export function ReviewBar({ state }: { state: AppState }) {
  const bar = reviewBar(state);
  const pack = screenerStatusLine(state.screener);
  return (
    <div class="review-bar" role="group" aria-label="Review on screen">
      {bar.logo ? <img class="review-logo" src={bar.logo.dataUri} alt={`Logo: ${bar.logo.label}`} /> : null}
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
    </div>
  );
}
