// The deck's slide plan (deck-design-system.md §6; Q-32, Q-40; E-73, E-74, E-138; U-45, U-46, U-68): the ordered list
// of slides a review's deck holds, per mode, with each slide's section, title, whether its data is present and why not,
// and whether a renderer exists in this build. A slide whose data is missing is listed as absent with its reason, never
// dropped and never emitted empty. The picker (deck-picker.ts) and every download read this one plan.
//
// One source of truth (I-35): manifest.ts and its config/slide-manifest.json are the source for every component they
// list: its section (id, title, number), its inclusion rule and whether it has a renderer (RENDERED_COMPONENTS). This
// plan derives those facts from them and adds only what they do not hold yet: the full section order of §6, the
// components without a renderer, the dividers and the frame slides this folder renders (cover, dividers, disclaimer,
// closing). A component in slide-manifest.json takes its rule from there; a section there that disagrees with the plan
// (another id, title or number) stops the module from loading (`planDrift`), so the two can never drift apart.
// manifest.ts is bundled into the page through the deck wiring, so it is read here, never edited (the page stays
// byte-identical). The order, the divider titles and the slides off by default are the owner's (CR-0035,
// 26 Dec 2026; D285); they replace the design system's default order (Q-32, Q-40).

import { NOT_BUILT_SLIDES, RENDERED_COMPONENTS, SLIDE_MANIFEST, type SlideManifest } from './manifest.ts';

export type DeckMode = 'RO' | 'RB';
export const DECK_MODES: readonly DeckMode[] = ['RO', 'RB'];

export type SlideRole = 'cover' | 'title' | 'divider' | 'content' | 'disclaimer' | 'closing';

/** 'always': the slide needs no data of the review. 'data': it is present only when the review states so. */
export type DataRule = 'always' | 'data';

type SlideDef = {
  id: string; title: string; role: SlideRole; rule: DataRule;
  /** False for an analyst toggle: the slide is in a deck only when the analyst ticks it (CR-0035, D285). */
  byDefault: boolean;
  /** Modes whose deck may hold the slide; every mode of its section when absent. */
  modes?: readonly DeckMode[];
};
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

const c = (id: string, title: string, rule: DataRule = 'data', role: SlideRole = 'content'): SlideDef => ({ id, title, role, rule, byDefault: true });
/** An analyst toggle: off by default (CR-0035, D285). Nothing is removed: a tick in the picker puts the slide in the deck. */
const off = (id: string, title: string, rule: DataRule = 'data', role: SlideRole = 'content'): SlideDef => ({ ...c(id, title, rule, role), byDefault: false });
const BOTH: readonly DeckMode[] = ['RO', 'RB'];

/**
 * The deck's sections and slides in order (CR-0035): the owner's client deck, one divider per section with its title. A slide
 * his order does not name is an analyst toggle, off by default (`off`, D285). Slide ids are component ids; ":variant" tells a
 * component's second use apart. A section id is a key, kept when its title changes ('portfolio-overview' is "Portfolio Update",
 * 'holdings-performance' "Portfolio Holdings & Analytics"): the picks, the audit and slide-manifest.json name it.
 * C-02 stays on although his order has one cover: it is the only front slide with the as-on date, the family label and the scope's
 * name. Batch B3 switches it off when the new cover carries the name and the date.
 * The CIO pages C-46 to C-53 follow their own lines' ticks on screen (a page with a ticked line is in the deck), with no second tick.
 * C-13 and C-14 keep the switch they have in section 3 (CR-0020), which is off by default: one tick, not two.
 * W-117a, decision D20 (the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): C-09
 * and C-10 take the screen's own titles, "Client Allocation" and "Distributor Allocation" (one fact, one wording).
 */
const SECTIONS: readonly SectionDef[] = [
  { id: 'opening', title: 'Opening', modes: BOTH, divider: false, downloadable: false, slides: [
    c('C-01', 'Cover', 'always', 'cover'), c('C-02', 'Title', 'always', 'title'),
  ] },
  { id: 'market-update', title: 'Market Update', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-04', 'Market update'),
  ] },
  { id: 'portfolio-overview', title: 'Portfolio Update', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-07', 'Review snapshot'), c('C-08', 'Asset allocation'), off('C-09', 'Client Allocation'), c('C-18', 'Mutual fund equity overview'),
    c('C-10', 'Distributor Allocation'), c('C-11', 'AMC allocation'), off('C-12', 'IPS compliance'),
    c('C-45', 'How many funds do the same job'), c('C-24', 'Contributors and laggards'), c('C-19', 'Mutual fund analysis by category'),
    off('C-20:current', 'Portfolio quants'), c('C-44', 'Portfolio Observations'), c('C-52', 'Discussion points'),
    c('C-13', 'Observations'), c('C-14', 'SWOT'),
  ] },
  { id: 'holdings-performance', title: 'Portfolio Holdings & Analytics', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-21', 'Holdings', 'always'), c('C-51', 'Liquidity and cash flow'),
    c('C-15:current', 'Equity analytics'), c('C-50', 'Economic look-through'), c('C-16:current', 'Debt analytics'),
    c('C-48', 'Debt portfolio'), c('C-17:current', 'Overlap matrix'), c('C-46', 'Fund quality and risk'), c('C-49', 'PMS and AIF'),
    off('C-42', 'Historical analytics'), off('C-43', 'Drawdown comparison'),
  ] },
  { id: 'rebalancing', title: 'Rebalancing Opportunities', modes: ['RB'], divider: true, downloadable: true, slides: [
    c('C-27', 'Rebalancing proposal'), c('C-15:post', 'Equity analytics, post'), c('C-16:post', 'Debt analytics, post'),
    c('C-17:post', 'Overlap matrix, post'), off('C-20:proposed', 'Portfolio quants, proposed'), off('C-30', 'Pre and post composition'),
    off('C-31', 'Pre and post projection'), off('C-32', 'Redemption plan'), off('C-33', 'Transition plan'), off('C-39', 'Tax impact of the plan'),
    off('C-28', 'Rebalancing holdings'), off('C-29', 'Rebalancing impact'), off('C-40', 'AI analyst'), off('C-26', 'Current vs sample'),
  ] },
  { id: 'taxation', title: 'Taxation', modes: BOTH, divider: false, downloadable: true, slides: [
    off('C-34', 'Long and short term gains'), off('C-35', 'Tax totals'), off('C-36', 'Tax by holding'),
    off('C-37', 'Tax harvesting'), off('C-38', 'Tax losses'),
  ] },
  { id: 'annexure', title: 'Annexure', modes: BOTH, divider: true, downloadable: true, slides: [
    c('C-22', 'Performance'), { ...c('C-23', 'Proposed funds performance'), modes: ['RB'] },
    off('C-25', 'Cost analysis', 'always'), c('C-47', 'Cost efficiency'), off('C-41', 'Annexure by product'), off('C-24:tree', 'Fund IRR tree'),
    c('C-53', 'Data and methodology'),
  ] },
  { id: 'closing', title: 'Closing', modes: BOTH, divider: false, downloadable: false, slides: [
    c('C-05', 'Disclaimer', 'always', 'disclaimer'), c('C-06', 'Thank you', 'always', 'closing'),
  ] },
];

/** The frame slides this folder renders itself (frame-build.ts): cover, title (W-120), divider, disclaimer, closing. */
export const FRAME_COMPONENTS: readonly string[] = ['C-01', 'C-02', 'C-03', 'C-05', 'C-06'];

/**
 * Whether a slide has a renderer: a frame slide always; a content component when it is in `rendered`, by default
 * manifest.ts RENDERED_COMPONENTS (the one list of content renderers), unless the slide is one its renderer does not
 * draw (manifest.ts NOT_BUILT_SLIDES, for example the C-24 tree page).
 */
export function isBuilt(id: string, rendered: readonly string[] = RENDERED_COMPONENTS): boolean {
  const component = id.split(':')[0] as string;
  return FRAME_COMPONENTS.includes(component) || (rendered.includes(component) && !NOT_BUILT_SLIDES.includes(id));
}

/**
 * Where slide-manifest.json and this plan disagree; empty when they agree. A section of the JSON must be a section of
 * the plan with the same title and the same number (its 1-based place in the Review Only order), and each of its
 * components a slide of that section.
 */
export function planDrift(m: SlideManifest): string[] {
  const out: string[] = [];
  const ro = SECTIONS.filter((s) => s.modes.includes('RO'));
  for (const sec of m.sections) {
    const def = SECTIONS.find((s) => s.id === sec.id);
    if (!def) { out.push(`section ${sec.id} is not in the deck plan`); continue; }
    if (def.title !== sec.title) out.push(`section ${sec.id}: title ${sec.title} in the manifest, ${def.title} in the plan`);
    const n = ro.indexOf(def) + 1;
    if (n !== sec.n) out.push(`section ${sec.id}: number ${sec.n} in the manifest, ${n} in the plan`);
    for (const c of sec.components) {
      if (!def.slides.some((s) => s.id.split(':')[0] === c.id)) out.push(`${c.id} is in ${sec.id} in the manifest, not in the plan`);
    }
  }
  return out;
}

/** The refusal text for a drift, or null when plan and manifest agree. Returned to the deck builder, never thrown at import. */
export function planDriftRefusal(m: SlideManifest): string | null {
  const drift = planDrift(m);
  return drift.length ? `deck plan and slide-manifest.json disagree: ${drift.join('; ')}` : null;
}

/** The rule of a component: slide-manifest.json's when it lists the component, else the plan's. */
function ruleOf(m: SlideManifest, s: SlideDef): DataRule {
  const component = s.id.split(':')[0];
  for (const sec of m.sections) for (const c of sec.components) if (c.id === component) return c.include === 'always' ? 'always' : 'data';
  return s.rule;
}

export type DataStatus = { present: true } | { present: false; reason: string };

/**
 * What the review has: data status by slide id (for example 'C-15:current'); a slide with no entry is absent. The
 * order of the keys has no effect: the plan's order is the declared order of §6. `rendered`: the content components
 * with a renderer, by default manifest.ts RENDERED_COMPONENTS (a test or a later piece passes its own).
 */
export type DeckFacts = { mode: DeckMode; data: Readonly<Record<string, DataStatus>>; rendered?: readonly string[] };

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
  /** False for an analyst toggle: in a deck only when ticked (CR-0035). */
  byDefault: boolean;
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
  const rendered = facts.rendered ?? RENDERED_COMPONENTS;
  for (const def of SECTIONS.filter((s) => s.modes.includes(facts.mode))) {
    const own: DeckSlide[] = def.slides.filter((s) => !s.modes || s.modes.includes(facts.mode)).map((s) => {
      const status = ruleOf(SLIDE_MANIFEST, s) === 'always' ? ({ present: true } as DataStatus) : (Object.hasOwn(facts.data, s.id) ? facts.data[s.id] : undefined);
      const present = status?.present === true;
      const reason = present ? null : (status && !status.present && status.reason.trim() !== '' ? status.reason : REASON_NOT_STATED);
      return { id: s.id, component: s.id.split(':')[0] as string, section: def.id, title: s.title, role: s.role, position: 0, dataPresent: present, reason, built: isBuilt(s.id, rendered), byDefault: s.byDefault };
    });
    const hasContent = own.some((s) => s.role === 'content' && s.dataPresent);
    const list: DeckSlide[] = def.divider
      ? [{ id: `C-03:${def.id}`, component: 'C-03', section: def.id, title: def.title, role: 'divider', position: 0, dataPresent: hasContent, reason: hasContent ? null : REASON_EMPTY_SECTION, built: true, byDefault: true }, ...own]
      : own;
    sections.push({ id: def.id, title: def.title, order: sections.length + 1, hasContent, downloadable: def.downloadable, slides: list });
    slides.push(...list);
  }
  slides.forEach((s, i) => { s.position = i + 1; });
  return { mode: facts.mode, sections, slides };
}
