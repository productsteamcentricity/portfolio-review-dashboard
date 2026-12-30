// The picker's view-model and the slide selection (U-45, U-46, U-68; Q-40 defaults, awaiting the owner): what a
// "choose slides and download" screen shows, and which slides each kind of download holds. Reads the plan
// (deck-manifest.ts); renders nothing; the screen is a later piece.
//
// Q-40 default rules, as the documents give them:
//   full deck          every slide that can be produced and is on by default, dividers and the disclaimer included, and
//                      every analyst toggle the analyst ticked (CR-0035, D285; until then every slide that can be produced);
//   picked deck        the slides picked, the disclaimer always, a divider wherever a picked slide sits in its section,
//                      unless the analyst unticked it (CR-0065: each divider has a tick of its own, on by default);
//   single section     that section's own content slides (its toggles when ticked, or when it has no other slide)
//                      and the disclaimer ("Disclaimer always (compliance)"): no
//                      divider, no cover, no thank you;
//   sections subset    the cover, the chosen sections (divider and content slides each), the disclaimer and the
//                      closing: the ticket's per-section download. DEFAULT AWAITING THE OWNER: Q-40 speaks of one
//                      section only, and for it says no divider and no thank you.
// The disclaimer (C-05) is required in every scope: no option leaves it out, and a selection without it reports it in
// `missingRequired` and has no deck. A slide is "producible" when its data is present and a renderer exists. A download
// exists only where at least one content slide is producible (deck-design-system.md §6, KI-124 class): a selection with
// none (for example the cover alone) is "nothing selected", never a deck.

import type { DeckManifest, DeckSlide, SlideRole } from './deck-manifest.ts';

export type PickerState =
  /** The user may tick it. */
  | 'selectable'
  /** Always in a picker deck (the disclaimer). */
  | 'always'
  /** Follows the picks (a divider). CR-0065: the analyst can untick it in the picker; it is then left out of the selected slides. */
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
  /** The default picks: every selectable slide that is on by default, in deck order. */
  defaultSelection: string[];
  downloads: SectionDownload[];
};

/** A slide that can go into a deck now. */
export function producible(s: DeckSlide): boolean {
  return s.dataPresent && s.built;
}

export const REASON_NO_SLIDE_ON = 'No slide of the section is in this deck';
export const REASON_NO_PRODUCIBLE = 'No slide of the section can be produced yet';
/** CR-0065: why a divider is not in the selected slides though a picked slide sits in its section. */
export const REASON_DIVIDER_UNTICKED = 'The section divider is unticked in the slide picker';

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
  // Cover and closing are tickable and on by default (Q-40); a toggle is tickable and off (CR-0035, D285).
  return { ...base, state: 'selectable', selectedByDefault: s.byDefault, reason: null };
}

/**
 * The slides of a section's single-section download: its producible content slides that are on by default or in `include`
 * (the ticked toggles). A section with toggles only (Taxation) gives them all: its download is the analyst's ask for them.
 */
function sectionSlides(m: DeckManifest, sectionId: string, include: readonly string[] = []): DeckSlide[] {
  const s = m.sections.find((x) => x.id === sectionId);
  const can = s && s.downloadable ? s.slides.filter((x) => x.role === 'content' && producible(x)) : [];
  const on = can.filter((x) => x.byDefault || include.includes(x.id));
  return on.length ? on : can;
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
  | { scope: 'full'; /** Analyst toggles ticked in the picker (CR-0035). */ include?: readonly string[] }
  | { scope: 'picked'; ids: readonly string[]; /** CR-0065: the dividers the analyst unticked: left out though a picked slide sits in their section. */ noDivider?: readonly string[] }
  | { scope: 'section'; sectionId: string; include?: readonly string[] }
  | { scope: 'sections'; sectionIds: readonly string[] };

export type Selection = {
  /** The slides of the deck, in deck order (the plan's positions, never the order of a request). */
  ids: string[];
  /** A requested slide or section left out, with the reason: never dropped silently. */
  left: Array<{ id: string; reason: string }>;
  /** A slide the rules require that cannot be produced (the disclaimer): the selection has no deck. */
  missingRequired: Array<{ id: string; reason: string }>;
  /** Nothing to download, and why; null otherwise. When set, `ids` is empty. */
  empty: string | null;
};

/** Why a toggle is not in the full deck (CR-0035, D285). */
export const REASON_OFF_BY_DEFAULT = 'Off by default: tick it to add it';

/** The toggles among the picks: what a full deck or a section adds to its default slides. */
export function tickedToggles(m: DeckManifest, picks: readonly string[] | null): string[] {
  return picks === null ? [] : m.slides.filter((s) => !s.byDefault && picks.includes(s.id)).map((s) => s.id);
}

export const DISCLAIMER_ID = 'C-05';
export const NOTHING_SELECTED = 'Nothing selected: no content slide would be in the deck';
export const REASON_DISCLAIMER_REQUIRED = 'The disclaimer is required in every deck and cannot be produced';

/** The slides of a download under the Q-40 default rules (and the sections-subset default above). */
export function resolveSelection(m: DeckManifest, req: SelectionRequest): Selection {
  const left: Selection['left'] = [];
  const missingRequired: Selection['missingRequired'] = [];
  const ok = (s: DeckSlide): boolean => unavailableReason(m, s) === null;
  const want = new Set<string>();
  if (req.scope === 'full') {
    for (const s of m.slides) {
      const r = unavailableReason(m, s);
      if (r === null && (s.byDefault || req.include?.includes(s.id))) want.add(s.id);
      else if (s.role !== 'disclaimer') left.push({ id: s.id, reason: r ?? REASON_OFF_BY_DEFAULT });
    }
    // A divider needs a slide of its section in this deck: a section whose only slides are toggles left off has none.
    for (const s of m.slides) {
      if (s.role !== 'divider' || !want.has(s.id) || m.slides.some((x) => x.section === s.section && x.role === 'content' && want.has(x.id))) continue;
      want.delete(s.id);
      left.push({ id: s.id, reason: REASON_NO_SLIDE_ON });
    }
  } else if (req.scope === 'section') {
    const sec = m.sections.find((x) => x.id === req.sectionId);
    if (!sec) return { ids: [], left: [], missingRequired: [], empty: `No section ${req.sectionId} in this deck` };
    if (!sec.downloadable) return { ids: [], left: [], missingRequired: [], empty: `${sec.title} has no download of its own` };
    for (const s of sectionSlides(m, req.sectionId, req.include)) want.add(s.id);
  } else if (req.scope === 'sections') {
    const chosen = new Set<string>();
    for (const id of req.sectionIds) {
      const sec = m.sections.find((x) => x.id === id);
      if (!sec) left.push({ id, reason: `No section ${id} in this deck` });
      else if (!sec.downloadable) left.push({ id, reason: `${sec.title} has no download of its own` });
      else if (sectionSlides(m, id).length === 0) left.push({ id, reason: REASON_NO_PRODUCIBLE });
      else chosen.add(id);
    }
    for (const s of m.slides) {
      if (!ok(s)) continue;
      if (s.byDefault && (s.section === 'opening' || s.role === 'closing')) want.add(s.id);
      else if (chosen.has(s.section) && s.role === 'divider') want.add(s.id);
    }
    for (const id of chosen) for (const s of sectionSlides(m, id)) want.add(s.id);
  } else {
    for (const id of req.ids) {
      const s = m.slides.find((x) => x.id === id);
      if (!s) { left.push({ id, reason: 'Not a slide of this deck' }); continue; }
      if (s.role === 'divider' || s.role === 'disclaimer') { left.push({ id, reason: 'Follows the rules, not the picks' }); continue; }
      const r = unavailableReason(m, s);
      if (r !== null) { left.push({ id, reason: r }); continue; }
      want.add(id);
    }
    const sectionsHit = new Set(m.slides.filter((s) => want.has(s.id) && s.role === 'content').map((s) => s.section));
    // CR-0065: a divider the analyst unticked is left out, and listed with the reason; every other follows its section as before
    for (const s of m.slides) {
      if (s.role !== 'divider' || !sectionsHit.has(s.section) || !ok(s)) continue;
      if (req.noDivider?.includes(s.id)) left.push({ id: s.id, reason: REASON_DIVIDER_UNTICKED }); else want.add(s.id);
    }
  }
  // The disclaimer, in every scope.
  for (const s of m.slides.filter((x) => x.role === 'disclaimer')) {
    const r = unavailableReason(m, s);
    if (r === null) want.add(s.id); else missingRequired.push({ id: s.id, reason: `${REASON_DISCLAIMER_REQUIRED}: ${r}` });
  }
  const ids = m.slides.filter((s) => want.has(s.id)).map((s) => s.id);
  const hasContent = m.slides.some((s) => want.has(s.id) && s.role === 'content');
  if (!hasContent) return { ids: [], left, missingRequired, empty: NOTHING_SELECTED };
  if (missingRequired.length) return { ids: [], left, missingRequired, empty: REASON_DISCLAIMER_REQUIRED };
  return { ids, left, missingRequired, empty: null };
}
