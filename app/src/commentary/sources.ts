// CR-0041: where each figure of an observation comes from. A figure is printed by a slide of the deck, or it is worked from figures
// of the review (a sum, a share, a distance), or it is a limit. The slide an observation names follows from its figures, so a slide
// is named only when it prints a figure of the sentence, or the figures one of them is worked from. The acceptance test
// (tests/acceptance/deck-commentary.test.ts) looks every figure up on its slide, beside the name it is said of, and works every
// derived one again.

export type Source =
  /** Printed by one of these slides, the best first. */
  | { kind: 'printed'; slides: readonly string[] }
  /** Worked from other figures: how, and the slides that print those. */
  | { kind: 'derived'; how: string; slides: readonly string[] }
  /** A limit, a floor or a plain count of things: no slide is named for it. */
  | { kind: 'plain' };

const printed = (...slides: string[]): Source => ({ kind: 'printed', slides });
const derived = (how: string, ...slides: string[]): Source => ({ kind: 'derived', how, slides });

const HOLDINGS = 'C-21', EQUITY = 'C-15:current', DEBT = 'C-16:current', OVERLAP = 'C-17:current', PERFORMANCE = 'C-22', COST = 'C-25';

export const SOURCES = {
  name: { kind: 'plain' }, limit: { kind: 'plain' }, count: { kind: 'plain' },
  'debt value': printed('C-08'),
  'fall in shares': derived('a tenth of the equity value', 'C-08'),
  'houses above the cap': derived('the shares of the houses above the cap, each as printed, added', 'C-11'),
  'house value': derived('the mutual fund holdings of the house, added', 'C-11'),
  'house shares': printed('C-11'),
  'manager share': derived('the equity funds the manager runs, over all equity funds'),
  'line share': printed(HOLDINGS), 'line value': printed(HOLDINGS),
  'scheme with its plans': printed('C-12'),
  'share of the gain': derived('the holding\'s gain over the portfolio\'s gain', HOLDINGS),
  'five largest': derived('the five largest lines, added', HOLDINGS),
  'small lines': derived('the lines under the floor, added', HOLDINGS),
  'sector': printed(EQUITY), 'sector above its limit': derived('the sector\'s share less the limit', EQUITY),
  'sector debt': derived('the debt of the look-through lent to the sector'),
  'stock counts': printed(EQUITY), 
  'closest pair': printed(OVERLAP),
  'Regular cost of the funds named': derived('for each Regular holding of the funds named, its value times the Regular ratio less the Direct ratio'),
  'Regular plans': derived('the Regular holdings whose two ratios are known'),
  'value in Regular plans': derived('the Regular holdings whose two ratios are known, added'), 'gap of the Regular plans': derived('their cost above Direct over their value'), 'plans not stated': derived('the funds whose names state no plan, added'),
  'cluster value': derived('the funds of the group, added'),
  'category value': printed('C-18'), 'category share': printed('C-18'),
  'plan value': derived('the scheme\'s holdings in the plan, added', HOLDINGS),
  'company': derived('the company\'s shares, its part in the funds and its debt, added'),
  'company in shares': derived('the company\'s shares, added over the clients', HOLDINGS),
  'direct shares': derived('the shares held directly that the funds also hold', HOLDINGS),
  'fund return': printed(HOLDINGS),
  // CR-0051: the figures of the combined insights
  // no slide but the Review Snapshot prints the portfolio's own XIRR, so the text names its basis and points nowhere
  'portfolio return': derived('the portfolio\'s XIRR, and that of the same cash flows in its benchmarks, from the transactions file'), 'portfolio excess': derived('the portfolio\'s XIRR less its benchmarks\', both as printed'),
  'pooled return': derived('the XIRR of the pooled transactions of the funds named, and of the same flows in their benchmarks', HOLDINGS), 'pooled excess': derived('the one less the other, both as printed', HOLDINGS),
  'cost of the active funds': derived('their expense ratios at the plan held, weighted by value', COST),
  'part of the category behind': derived('the funds behind on two periods or more, over the category', PERFORMANCE), 'funds of the category behind': derived('those funds, counted', PERFORMANCE),
  'line share after the plan': derived('the value of the scheme or holding after the plan, over the portfolio after it', 'C-27'),
  'company after the plan': derived('the company\'s shares, its part in the funds and its debt after the plan, over the debt or the portfolio after it'),
  'equity net of hedges': derived('the equity and the shares inside hybrid funds, less the part the funds hedge, over the portfolio'),
  'positions the plan exits': derived('those of which nothing is left after the plan, counted', 'C-27'),
  'active equity funds': derived('the equity funds that are neither index funds nor ETFs, counted'), 'funds for each company': derived('the stock positions over the unique companies, whole', EQUITY),
  'funds of the category': derived('the active equity funds of the category, counted', 'C-18'), 'fund risk': derived('the fund\'s and its category\'s three-year alpha, from the MF Analysis', 'C-19'),
  'large caps in a fund': derived('the large-cap share of the fund\'s own equity, from its look-through', EQUITY), 'large cap funds': derived('the equity funds of the Large Cap category, counted', 'C-18'),
  'overlap of two funds': derived('the common weight of the two funds, from the overlap matrix', OVERLAP), 'costly funds of the house': derived('the house\'s funds among the five of the largest value times expense ratio', COST),
  'small caps': printed(EQUITY), 'small cap funds': derived('the small-cap equity funds, counted'), 'young small cap funds': derived('those without risk ratios because of their age, counted'),
  'debt yield': printed(DEBT), 'debt duration': printed(DEBT), 'direct debt': printed('C-08'),
  'largest contributors': derived('allocation multiplied by XIRR, holding by holding, the three largest over all', 'C-24', HOLDINGS),
  'holdings behind since purchase': derived('the active fund holdings of a year or more whose XIRR is below their benchmark\'s', HOLDINGS), 'funds behind on both': derived('those among them that also trail over market periods, counted', PERFORMANCE),
  'money the plan moves': printed('C-27'), 'funds under the plan': derived('the mutual funds held now and after the plan, each scheme once', 'C-27'),
  'class after the plan': derived('a class that the plan leaves outside its range, on the basis of its row of the profile', 'C-12'),
  'mix after the plan': derived('the equity and the debt class over the portfolio after the plan', 'C-27'),
  'laggards share': derived('the funds named as behind, over the portfolio'),
  'gap to benchmark': derived('the fund\'s return and its benchmark\'s, both as printed, one less the other', PERFORMANCE),
  'funds ahead': derived('the funds ahead of their peers, over the equity funds', 'C-19'),
  'funds behind': derived('the funds behind their peers, added', 'C-19'),
  'funds behind their benchmarks': derived('the funds that print behind on two periods or more, added', PERFORMANCE),
  'funds compared': derived('the active funds with a benchmark, added', PERFORMANCE),
  'high grade': derived('the high-grade ratings over the credit', DEBT),
  'issuer': printed(DEBT),
  'class counting hybrids': printed('C-12'), 'distance to the range': derived('the class above or below its range, in rupees', 'C-12'),
  'cost': derived('the weighted cost, as a percentage', COST, 'C-12'),
  'cost above the ceiling': derived('the weighted cost less the ceiling', COST, 'C-12'),
  'value with a fee': derived('the value whose fee is known or assumed', COST),
} as const satisfies Readonly<Record<string, Source>>;
export type SourceId = keyof typeof SOURCES;

/** At most this many slides are named after an observation. */
const MOST_NAMED = 2;
/** The slides an observation names: for each of its figures, in the order they are said, the first slide of this deck that prints it
 * (or what it is worked from: in a deck of several clients the holdings slides print each line's value, not its share of the whole). */
export function slidesOfFacts(facts: ReadonlyArray<{ source: string }>, inDeck: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const f of facts) {
    const s: Source | undefined = (SOURCES as Readonly<Record<string, Source>>)[f.source];
    if (!s || s.kind === 'plain') continue;
    const id = s.slides.find((x) => inDeck.has(x));
    if (id !== undefined && !out.includes(id)) out.push(id);
  }
  return out.slice(0, MOST_NAMED);
}
