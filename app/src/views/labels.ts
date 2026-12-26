// Display labels the analyst edits (U-65; Q-68) and the export file names built from them (D-039 point 7).
// A label is checked before it is used, so no output carries an empty label, a control character or an en or em
// dash (D-029).

import type { OverviewVM } from './overview-vm.ts';
import { dayToIso } from '../engine/dates.ts';

export const DEFAULT_FAMILY_LABEL = 'Family';
export const MAX_LABEL_LENGTH = 40;

// C0 and C1 control characters and DEL; a tab or line break inside a label counts as one.
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F]/;
/** Every such character of a text (views/deck-names.ts). */
export const NO_CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const DASH_RE = /[\u2013\u2014]/;

/** Checks a display label: trimmed, inner spaces collapsed, 1 to 40 characters, no control character, no en or em dash. */
export function checkLabel(input: string): { ok: true; label: string } | { ok: false; reason: string } {
  const trimmed = input.trim();
  if (CONTROL_RE.test(trimmed)) return { ok: false, reason: 'A label cannot hold a tab, a line break or another control character.' };
  const label = trimmed.replace(/ {2,}/g, ' ');
  if (label === '') return { ok: false, reason: 'A label cannot be empty.' };
  if ([...label].length > MAX_LABEL_LENGTH) return { ok: false, reason: `A label has at most ${MAX_LABEL_LENGTH} characters.` };
  if (DASH_RE.test(label)) return { ok: false, reason: 'A label cannot hold an en or em dash; use a hyphen instead.' };
  return { ok: true, label };
}

/** The family label as a file-name part: letters and digits, other runs as one underscore; "Family" when none is left. */
export function fileSlug(label: string): string {
  const slug = label.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40).replace(/_+$/g, '');
  return slug === '' ? DEFAULT_FAMILY_LABEL : slug;
}

function stem(vm: OverviewVM, what: string): string {
  const date = vm.meta.asOnDay === null ? 'no-date' : dayToIso(vm.meta.asOnDay);
  const preview = vm.meta.channel === 'preview' ? '_PREVIEW' : '';
  return `${fileSlug(vm.meta.familyLabel)}_${what}_${date}${preview}`;
}

/** "<family>_Asset_Allocation_<YYYY-MM-DD or no-date>[_PREVIEW].pptx". */
export function deckFileName(vm: OverviewVM): string {
  return `${stem(vm, 'Asset_Allocation')}.pptx`;
}

/** "<family>_Portfolio_Overview[_<scope>]_<YYYY-MM-DD or no-date>[_PREVIEW].xlsx". W-118b2 (D19: the Moderator's decision under the
 * owner's delegation of 10 Dec 2026, he can overturn it): `scopePart` as frameDeckFileName's (deckScopeOf's filePart: null for the
 * family, "Client_<n>" or "Adviser_<n>", the place in the base file, never a name), put where the deck's file name puts it. */
export function workbookFileName(vm: OverviewVM, scopePart: string | null = null): string {
  const name = 'Portfolio_Overview';
  return `${stem(vm, scopePart ? `${name}_${scopePart}` : name)}.xlsx`;
}

/**
 * A31 (U-45, U-46, U-47; AC-02 "file names carry the scope"): the file name of a deck from the screen's picker.
 * "<family>_Portfolio_Review[_<scope>]_<YYYY-MM-DD or no-date>[_PREVIEW].pptx" for the full deck; a subset names what it
 * holds in place of "Portfolio_Review": "Selected_Slides" for the picked slides, the section's title for a section
 * ("Portfolio_Overview"). `scopePart` is null for the family and "Client_<n>" or "Adviser_<n>" otherwise (the place in the
 * base file, never a name). DEFAULT AWAITING THE OWNER: the subset and scope words of the name.
 */
export function frameDeckFileName(vm: OverviewVM, what: { kind: 'full' } | { kind: 'picked' } | { kind: 'section'; title: string }, scopePart: string | null): string {
  const name = what.kind === 'full' ? 'Portfolio_Review' : what.kind === 'picked' ? 'Selected_Slides' : fileSlug(what.title);
  return `${stem(vm, scopePart ? `${name}_${scopePart}` : name)}.pptx`;
}

/** W-192: the overlap picture of section 4 (live downloadOvImage, "Overlap Matrix_<family>_<date>.png"), named by the rules of
 * the other downloads: "<family>_Overlap_Matrix[_<scope>]_<YYYY-MM-DD or no-date>[_PREVIEW].png", `scopePart` as
 * frameDeckFileName's. */
export function overlapImageFileName(vm: OverviewVM, scopePart: string | null): string {
  const name = 'Overlap_Matrix';
  return `${stem(vm, scopePart ? `${name}_${scopePart}` : name)}.png`;
}
