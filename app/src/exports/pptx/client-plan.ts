// The order of the client-ready deck (CR-0035; the owner's order of 26 Dec 2026): one divider per section with its title, and
// the slides that are off by default. The slides themselves, with their titles and data rules, are the catalogue's
// (deck-manifest.ts SECTIONS); every slide of it has one place here (deck-manifest.ts clientPlanDrift, a test and a refusal).
// A section id is a key, kept when its title changes ('portfolio-overview' is "Portfolio Update", 'holdings-performance'
// "Portfolio Holdings & Analytics"): the picks and the audit name it. Plain values only, nothing computed at import: the
// current dashboard's insights bundle reaches this file through the picker's view-model and must not carry it.
//
// The cover is the one title page (CR-0042): C-02, the second one, is in the catalogue and in no deck. The logo page (C-56, CR-0062)
// stands before it: the logo alone.
// The CIO pages C-46 to C-53 follow their own lines' ticks on screen (a page with a ticked line is in the deck), with no second
// tick. C-13 and C-14 keep the switch they have in section 3 (CR-0020), which is off by default: one tick, not two.

export type ClientSection = { id: string; title: string; slides: readonly string[] };

export const CLIENT_PLAN: readonly ClientSection[] = [
  { id: 'opening', title: 'Opening', slides: ['C-56', 'C-01'] },
  { id: 'market-update', title: 'Market Update', slides: ['C-04'] },
  { id: 'portfolio-overview', title: 'Portfolio Update', slides: [
    'C-07', 'C-08', 'C-09', 'C-18', 'C-10', 'C-11', 'C-12', 'C-45', 'C-24', 'C-19', 'C-20:current', 'C-44', 'C-52', 'C-13', 'C-14',
  ] },
  { id: 'holdings-performance', title: 'Portfolio Holdings & Analytics', slides: [
    'C-21', 'C-51', 'C-15:current', 'C-50', 'C-16:current', 'C-48', 'C-17:current', 'C-54', 'C-49', 'C-42', 'C-43',
  ] },
  { id: 'rebalancing', title: 'Rebalancing Opportunities', slides: [
    'C-54:pre', 'C-27', 'C-39', 'C-32', 'C-54:post', 'C-55', 'C-15:post', 'C-16:post', 'C-17:post', 'C-20:proposed', 'C-30', 'C-31', 'C-33', 'C-28', 'C-29', 'C-40', 'C-26', // CR-0063: C-39 straight after Portfolio Actions; CR-0067: C-32 after it
  ] },
  { id: 'taxation', title: 'Taxation', slides: ['C-34', 'C-35', 'C-36', 'C-37', 'C-38'] },
  { id: 'annexure', title: 'Annexure', slides: ['C-22', 'C-23', 'C-25', 'C-47', 'C-41', 'C-24:tree', 'C-53'] },
  { id: 'closing', title: 'Closing', slides: ['C-05', 'C-06'] },
];

/** Slides his order does not name: analyst toggles, off by default (D285). A tick in the picker puts one in the deck. */
export const TOGGLES: readonly string[] = [
  'C-09', 'C-12', 'C-20:current', 'C-42', 'C-43', 'C-20:proposed', 'C-30', 'C-31', 'C-33', 'C-28', 'C-29', 'C-40', 'C-26', // CR-0063, CR-0067: C-39 and C-32 are in a deck that has their figures
  'C-34', 'C-35', 'C-36', 'C-37', 'C-38', 'C-25', 'C-41', 'C-24:tree',
  'C-47', 'C-48', 'C-49', // CR-0047: until they are drawn again as the client slides are
];

/** Slides of the catalogue that no deck holds and the picker does not offer. C-46, Fund Quality and Risk (CR-0052): Portfolio Analytics
 * (C-54) says it, with the ratios of every category. */
export const IN_NO_DECK: readonly string[] = ['C-02', 'C-46'];

/** CR-0063: slides of the catalogue that the new dashboard's deck draws though manifest.ts RENDERED_COMPONENTS, which the current
 * dashboard's bundle carries too, does not list them; each with the title the picker shows (the catalogue keeps its own). */
export const DRAWN_HERE: Readonly<Record<string, string>> = { 'C-39': 'Cost and tax impact', 'C-32': 'What to sell, and when' };

/** Slides of a section of both modes that only a With Rebalancing deck may hold. */
export const WITH_REBALANCING_ONLY: readonly string[] = ['C-23'];

/** CR-0047: slides of the new dashboard's deck and picker that the catalogue (deck-manifest.ts SECTIONS) does not list: the current
 * dashboard's insights bundle carries that catalogue and must stay as it is. An entry moves into SECTIONS after the switch-over. */
export const DECK_ONLY: ReadonlyArray<{ id: string; title: string; rule: 'data' | 'always'; role: 'content' | 'logo'; /** Drawn by the screen's deck though manifest.ts RENDERED_COMPONENTS, which the bundle carries too, does not list it. */ drawn?: true }> = [
  // CR-0062: the first page, the logo alone; a frame slide (frame-build.ts draws it), in every deck that has a logo
  { id: 'C-56', title: 'Logo page', rule: 'always', role: 'logo', drawn: true },
  // CR-0052: the weighted analytics now (without a plan), before and after the plan, and the change
  { id: 'C-54', title: 'Portfolio analytics', rule: 'data', role: 'content', drawn: true },
  { id: 'C-54:pre', title: 'Pre-rebalancing portfolio analytics', rule: 'data', role: 'content', drawn: true },
  { id: 'C-54:post', title: 'Post-rebalancing portfolio analytics', rule: 'data', role: 'content', drawn: true },
  { id: 'C-55', title: 'Rebalance and why', rule: 'data', role: 'content', drawn: true },
];
