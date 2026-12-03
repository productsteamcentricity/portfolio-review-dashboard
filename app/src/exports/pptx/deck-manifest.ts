// The deck's slide plan (deck-design-system.md §6; Q-32, Q-40; E-73, E-74, E-138; U-45, U-46, U-68): the ordered list
// of slides a review's deck holds, per mode, with each slide's section, title, whether its data is present and why not,
// and whether a renderer exists in this build. A slide whose data is missing is listed as absent with its reason, never
// dropped and never emitted empty. The picker (deck-picker.ts) and every download read this one plan.
//
// This file stands beside manifest.ts (M1.4) and does not edit it: manifest.ts is bundled into the page through
// the deck wiring, and M9a part 1 wires nothing, so the built page stays byte-identical. A later piece folds the two
// (interface I-35). The order and the inclusion rules below are the design system's defaults (Q-32, Q-40 "Proceeding on
// default"), awaiting the owner. Part 2 (disclaimer C-05, closing C-06, per-section downloads) is carried here as
// entries so the order is complete; their renderers do not exist yet (`built` is false).

export type DeckMode = 'RO' | 'RB';
export const DECK_MODES: readonly DeckMode[] = ['RO', 'RB'];

export type SlideRole = 'cover' | 'title' | 'divider' | 'content' | 'disclaimer' | 'closing';

/** 'always': the slide needs no data of the review. 'data': it is present only when the review states so. */
export type DataRule = 'always' | 'data';

type SlideDef = { id: string; title: string; role: SlideRole; rule: DataRule };
type SectionDef = {
  id: string;
  title: string;
  /** Modes whose deck holds the section. */
  modes: readonly DeckMode[];
  /** True when the section opens with a divider (C-03) once it has a slide. */
  divider: boolean;
  /** True when a single-section download of it may exist (never the opening and the closing). */
  downloadable: boolean;
  slides: readonly SlideDef[];
};

const c = (id: string, title: string, rule: DataRule = 'data', role: SlideRole = 'content'): SlideDef => ({ id, title, role, rule });
const BOTH: readonly DeckMode[] = ['RO', 'RB'];

/** Section 6 of the design system, in order. Slide ids are component ids; ":variant" tells a component's second use apart. */
const SECTIONS: readonly SectionDef[] = [
  { id: 'opening', title: 'Opening', modes: BOTH, divider: false, downloadable: false, slides: [
    c('C-01', 'Cover', 'always', 'cover'), c('C-02', 'Title', 'always', 'title'),
  ] },
  { id: 'market-update', title: 'Market update', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-04', 'Market update'),
  ] },
  { id: 'review-snapshot', title: 'Review snapshot', modes: BOTH, divider: false, downloadable: true, slides: [
    c('C-07', 'Review snapshot'),
  ] },
  { id: 'portfolio-overview', title: 'Portfolio overview', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-08', 'Asset allocation', 'always'), c('C-09', 'Allocation by client'), c('C-10', 'Allocation by advisor'),
    c('C-11', 'AMC allocation'), c('C-12', 'IPS compliance'),
  ] },
  { id: 'observations', title: 'Observations', modes: BOTH, divider: false, downloadable: true, slides: [
    c('C-13', 'Observations'), c('C-14', 'SWOT'),
  ] },
  { id: 'analytics-overlap', title: 'Analytics and overlap', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-15:current', 'Equity analytics'), c('C-16:current', 'Debt analytics'), c('C-17:current', 'Overlap matrix'),
    c('C-24', 'Contributors and laggards'), c('C-18', 'Mutual fund equity overview'), c('C-19', 'Mutual fund analysis by category'),
    c('C-20:current', 'Portfolio quants'), c('C-42', 'Historical analytics'), c('C-43', 'Drawdown comparison'),
  ] },
  { id: 'holdings-performance', title: 'Holdings and performance', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-21', 'Holdings', 'always'), c('C-22', 'Performance'),
  ] },
  { id: 'rebalancing', title: 'Rebalancing', modes: ['RB'], divider: true, downloadable: true, slides: [
    c('C-20:proposed', 'Portfolio quants, proposed'), c('C-27', 'Rebalancing proposal'), c('C-30', 'Pre and post composition'),
    c('C-31', 'Pre and post projection'), c('C-32', 'Redemption plan'), c('C-33', 'Transition plan'),
    c('C-39', 'Tax impact of the plan'), c('C-28', 'Rebalancing holdings'), c('C-15:post', 'Equity analytics, post'),
    c('C-16:post', 'Debt analytics, post'), c('C-17:post', 'Overlap matrix, post'), c('C-29', 'Rebalancing impact'),
    c('C-23', 'Proposed funds performance'), c('C-40', 'AI analyst'), c('C-26', 'Current vs sample'),
  ] },
  { id: 'taxation', title: 'Taxation', modes: BOTH, divider: false, downloadable: true, slides: [
    c('C-34', 'Long and short term gains'), c('C-35', 'Tax totals'), c('C-36', 'Tax by holding'),
    c('C-37', 'Tax harvesting'), c('C-38', 'Tax losses'),
  ] },
  { id: 'annexure', title: 'Annexure', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-25', 'Cost analysis', 'always'), c('C-41', 'Annexure by product'), c('C-24:tree', 'Fund IRR tree'),
  ] },
  { id: 'closing', title: 'Closing', modes: BOTH, divider: false, downloadable: false, slides: [
    c('C-05', 'Disclaimer', 'always', 'disclaimer'), c('C-06', 'Thank you', 'always', 'closing'),
  ] },
];

/** The slides with a renderer in this build: C-01 and C-03 (this piece) and C-08 (M1.4). */
export function isBuilt(id: string): boolean {
  return id === 'C-01' || id === 'C-08' || id.startsWith('C-03:');
}

export type DataStatus = { present: true } | { present: false; reason: string };

/** What the review has: data status by slide id (for example 'C-15:current'). A slide with no entry is absent. */
export type DeckFacts = { mode: DeckMode; data: Readonly<Record<string, DataStatus>> };

export const REASON_NOT_STATED = 'Whether this review has the data was not stated';
export const REASON_EMPTY_SECTION = 'The section has no slide in this review';

export type DeckSlide = {
  /** Component id, ':variant' when the component appears twice, 'C-03:<section id>' for a divider. */
  id: string;
  /** The component id alone, for example 'C-15'. */
  component: string;
  section: string;
  title: string;
  role: SlideRole;
  /** 1-based position in the deck. */
  position: number;
  dataPresent: boolean;
  /** Why the data is absent; null when present. */
  reason: string | null;
  /** A renderer exists in this build. */
  built: boolean;
};

export type DeckSection = {
  id: string;
  title: string;
  /** 1-based position among the sections of this mode. */
  order: number;
  /** At least one content slide has its data. */
  hasContent: boolean;
  downloadable: boolean;
  slides: DeckSlide[];
};

export type DeckManifest = { mode: DeckMode; sections: DeckSection[]; slides: DeckSlide[] };

/** The slide plan for a review: sections of its mode in order, dividers placed where the section has content. */
export function buildDeckManifest(facts: DeckFacts): DeckManifest {
  if (!DECK_MODES.includes(facts.mode)) throw new RangeError(`unknown deck mode ${String(facts.mode)}`);
  const sections: DeckSection[] = [];
  const slides: DeckSlide[] = [];
  for (const def of SECTIONS.filter((s) => s.modes.includes(facts.mode))) {
    const own: DeckSlide[] = def.slides.map((s) => {
      const status = s.rule === 'always' ? ({ present: true } as DataStatus) : facts.data[s.id];
      const present = status?.present === true;
      const reason = present ? null : (status && !status.present && status.reason.trim() !== '' ? status.reason : REASON_NOT_STATED);
      return { id: s.id, component: s.id.split(':')[0] as string, section: def.id, title: s.title, role: s.role, position: 0, dataPresent: present, reason, built: isBuilt(s.id) };
    });
    const hasContent = own.some((s) => s.role === 'content' && s.dataPresent);
    const list: DeckSlide[] = def.divider
      ? [{ id: `C-03:${def.id}`, component: 'C-03', section: def.id, title: def.title, role: 'divider', position: 0, dataPresent: hasContent, reason: hasContent ? null : REASON_EMPTY_SECTION, built: true }, ...own]
      : own;
    sections.push({ id: def.id, title: def.title, order: sections.length + 1, hasContent, downloadable: def.downloadable, slides: list });
    slides.push(...list);
  }
  slides.forEach((s, i) => { s.position = i + 1; });
  return { mode: facts.mode, sections, slides };
}
