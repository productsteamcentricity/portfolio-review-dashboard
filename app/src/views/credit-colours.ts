// CR-0054: one colour for each credit category, on every slide and on the screen, by the category's name and never by its place in a
// list. Pure; the hexes are in config/credit-colours.json alone (views/colours.ts, which holds the asset classes' colours, is in the
// current page's bundle). The two constants are marked pure, so that this file does not enter that bundle through the slides that read it.

import file from '../config/credit-colours.json' with { type: 'json' };

const CREDIT: ReadonlyMap<string, string> = /* @__PURE__ */ (() => new Map(Object.entries(file.credit)))();

/** The colour of a credit category, by the rating group's label (engine/lookthrough/ratings.ts groupAmounts); null for a label that is none. */
export const creditColour = (label: string): string | null => CREDIT.get(label) ?? null;

/** The credit categories in the order a slide prints them: the best credit first, then what is not rated, then what is no credit, then
 * what the map or the source does not place. The keys of the colour map, so that no category stands without a colour. */
export const CREDIT_ORDER: readonly string[] = /* @__PURE__ */ (() => Object.freeze([...CREDIT.keys()]))();
