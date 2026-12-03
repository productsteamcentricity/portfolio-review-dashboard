// The picker's view-model and the slide selection (U-45, U-46, U-68; Q-40 defaults, awaiting the owner): what a
// "choose slides and download" screen shows, and which slides each kind of download holds. Reads the plan
// (deck-manifest.ts); renders nothing; the screen is a later piece.
//
// Q-40 default rules, as the documents give them:
//   full deck          every slide that can be produced, dividers and the disclaimer included;
//   picked deck        the slides picked, the disclaimer always, a divider wherever a picked slide sits in its section;
//   single section     that section's own content slides: no divider, no disclaimer, no cover, no thank you.
// A slide is "producible" when its data is present and a renderer exists in this build. A download exists only where
// at least one content slide is producible (KI-124 class).

import type { DeckManifest, DeckSlide, SlideRole } from './deck-manifest.ts';

export type PickerState =
  /** The user may tick it. */
  | 'selectable'
  /** Always in a picker deck (the disclaimer). */
  | 'always'
  /** Follows the picks (a divider). */
  | 'automatic'
  /** Cannot be in the deck; `reason` says why. */
  | 'unavailable';

export const REASON_NOT_BUILT = 'Not built yet in this version';

export type PickerEntry = {
  id: string;
  title: string;
  role: SlideRole;
  state: PickerState;
  selectedByDefault: boolean;
  reason: string | null;
};

export type PickerGroup = {
  sectionId: string;
  title: string;
  entries: PickerEntry[];
  counts: { selectable: number; always: number; automatic: number; unavailable: number; selectedByDefault: number };
};

export type SectionDownload = { sectionId: string; title: string; slideIds: string[] };

export type PickerVM = {
  mode: DeckManifest['mode'];
  groups: PickerGroup[];
  totals: { slides: number; selectable: number; unavailable: number; selectedByDefault: number };
  /** The default picks: every selectable slide, in deck order. */
  defaultSelection: string[];
  downloads: SectionDownload[];
};

/** A slide that can go into a deck now. */
export function producible(s: DeckSlide): boolean {
  return s.dataPresent && s.built;
}

export const REASON_NO_PRODUCIBLE = 'No slide of the section can be produced yet';

/**
 * Why a slide cannot be produced; null when it can. A divider needs a content slide of its section that can be
 * produced (so no divider ever stands alone or beside another divider).
 */
export function unavailableReason(m: DeckManifest, s: DeckSlide): string | null {
  if (!s.dataPresent) return s.reason;
  if (!s.built) return REASON_NOT_BUILT;
  if (s.role === 'divider') {
    const sec = m.sections.find((x) => x.id === s.section);
    if (!sec?.slides.some((x) => x.role === 'content' && producible(x))) return REASON_NO_PRODUCIBLE;
  }
  return null;
}

function entryOf(m: DeckManifest, s: DeckSlide): PickerEntry {
  const reason = unavailableReason(m, s);
  const base = { id: s.id, title: s.title, role: s.role };
  if (reason !== null) return { ...base, state: 'unavailable', selectedByDefault: false, reason };
  if (s.role === 'divider') return { ...base, state: 'automatic', selectedByDefault: false, reason: null };
  if (s.role === 'disclaimer') return { ...base, state: 'always', selectedByDefault: false, reason: null };
  return { ...base, state: 'selectable', selectedByDefault: true, reason: null };
}

/** The slides of a section's single-section download: its producible content slides only. */
function sectionSlides(m: DeckManifest, sectionId: string): DeckSlide[] {
  const s = m.sections.find((x) => x.id === sectionId);
  return s && s.downloadable ? s.slides.filter((x) => x.role === 'content' && producible(x)) : [];
}

export function sectionDownloadsOf(m: DeckManifest): SectionDownload[] {
  return m.sections
    .map((s) => ({ sectionId: s.id, title: s.title, slideIds: sectionSlides(m, s.id).map((x) => x.id) }))
    .filter((d) => d.slideIds.length > 0);
}

export function buildPicker(m: DeckManifest): PickerVM {
  const groups: PickerGroup[] = m.sections.map((sec) => {
    const entries = sec.slides.map((s) => entryOf(m, s));
    const n = (st: PickerState): number => entries.filter((e) => e.state === st).length;
    return {
      sectionId: sec.id, title: sec.title, entries,
      counts: { selectable: n('selectable'), always: n('always'), automatic: n('automatic'), unavailable: n('unavailable'), selectedByDefault: entries.filter((e) => e.selectedByDefault).length },
    };
  });
  const all = groups.flatMap((g) => g.entries);
  const defaultSelection = all.filter((e) => e.selectedByDefault).map((e) => e.id);
  return {
    mode: m.mode,
    groups,
    totals: { slides: all.length, selectable: all.filter((e) => e.state === 'selectable').length, unavailable: all.filter((e) => e.state === 'unavailable').length, selectedByDefault: defaultSelection.length },
    defaultSelection,
    downloads: sectionDownloadsOf(m),
  };
}

export type SelectionRequest =
  | { scope: 'full' }
  | { scope: 'picked'; ids: readonly string[] }
  | { scope: 'section'; sectionId: string };

export type Selection = {
  /** The slides of the deck, in deck order. */
  ids: string[];
  /** A requested slide left out, with the reason: never dropped silently. */
  left: Array<{ id: string; reason: string }>;
  /** A slide the rules require that cannot be produced (for example the disclaimer before it is built). */
  missingRequired: Array<{ id: string; reason: string }>;
  /** Nothing to download, and why; null otherwise. */
  empty: string | null;
};

/** The slides of a download under the Q-40 default rules. */
export function resolveSelection(m: DeckManifest, req: SelectionRequest): Selection {
  const left: Selection['left'] = [];
  const missingRequired: Selection['missingRequired'] = [];
  let ids: string[] = [];
  if (req.scope === 'full') {
    for (const s of m.slides) {
      const r = unavailableReason(m, s);
      if (r === null) ids.push(s.id); else left.push({ id: s.id, reason: r });
    }
  } else if (req.scope === 'section') {
    const sec = m.sections.find((x) => x.id === req.sectionId);
    if (!sec) return { ids: [], left: [], missingRequired: [], empty: `No section ${req.sectionId} in this deck` };
    ids = sectionSlides(m, req.sectionId).map((s) => s.id);
    if (!sec.downloadable) return { ids: [], left: [], missingRequired: [], empty: `${sec.title} has no download of its own` };
  } else {
    const picked = new Set<string>();
    for (const id of req.ids) {
      const s = m.slides.find((x) => x.id === id);
      if (!s) { left.push({ id, reason: 'Not a slide of this deck' }); continue; }
      if (s.role === 'divider' || s.role === 'disclaimer') { left.push({ id, reason: 'Follows the rules, not the picks' }); continue; }
      const r = unavailableReason(m, s);
      if (r !== null) { left.push({ id, reason: r }); continue; }
      picked.add(id);
    }
    const sectionsHit = new Set(m.slides.filter((s) => picked.has(s.id)).map((s) => s.section));
    for (const s of m.slides) {
      if (picked.has(s.id)) ids.push(s.id);
      else if (s.role === 'divider' && sectionsHit.has(s.section) && unavailableReason(m, s) === null) ids.push(s.id);
      else if (s.role === 'disclaimer') {
        const r = unavailableReason(m, s);
        if (r === null) ids.push(s.id); else missingRequired.push({ id: s.id, reason: r });
      }
    }
    if (picked.size === 0) return { ids: [], left, missingRequired, empty: 'No slide is picked' };
  }
  return { ids, left, missingRequired, empty: ids.length === 0 ? 'No slide can be produced' : null };
}
