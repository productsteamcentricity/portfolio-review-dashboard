// CR-0076 (D530): the words of the shared insight engine and of the earlier observation cards where an arbitrage fund is held. The shares and the
// cash of such a fund are cash, so what they say of one sector or one company is measured on the shares held, without that cash
// (views/cio-pages-vm.ts factsOfScope, views/observations-vm.ts); Equity Analytics prints its shares with the cash as a line inside the hundred.
// The sentences are the current dashboard's too and call their base "the equity looked through", "the equity" or "the equity portfolio": here they
// name the shares held. The coverage of the look-through ("on the 92% of equity looked through"), the equity fund money and the equity net of
// hedges of the portfolio are other things and keep their words.

import type { ComposedObservation, Composition } from '../observations/compose.ts';
import type { SheetSpec } from '../exports/xlsx/spec.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import { onSharesHeld } from '../commentary/net-equity.ts';
import { overSheet, overTexts } from './profile-choice.ts';

type Say = string | ((all: string, ...groups: Array<string | undefined>) => string);
const WORDS: ReadonlyArray<readonly [RegExp, Say]> = [
  [/\bof the (Rs [\d.,]+(?: (?:Cr|lakh))?) of equity looked through\b/g, 'of the $1 of shares held'],
  [/% of the equity looked through, held through\b/g, '% of the shares held, through'],
  [/(\bWith )?([\d.]+)% of the equity looked through\b/g, (all, coverage, n) => (coverage ? all : `${n}% of the shares held`)],
  [/% of the equity the portfolio holds through its funds and shares\b/g, '% of the shares the portfolio holds, directly and through its funds'],
  [/% of the listed equity\b/g, '% of the shares held'],
  [/\bThe equity leans on (.+?): ([\d.]+%) of it\b/g, 'The shares held lean on $1: $2 of them'],
  [/% of the equity is in\b/g, '% of the shares held are in'],
  [/% of the equity net of hedges\b/g, '% of the shares held, net of hedges'],
  [/% of the equity (?:book|portfolio)\b/g, '% of the shares held'],
  [/% of the equity\b(?! (?:fund|holdings|looked)\b)/g, '% of the shares held'],
  // the evidence panel: a figure's label, its base, and how the test works it out
  [/^Largest company's share of the equity looked through$/, 'Largest company\'s part of the shares held'],
  [/^Share of the equity looked through in that sector$/, 'Part of the shares held in that sector'],
  [/ in the equity looked through$/, ' in the shares held'],
  [/^of the equity the holdings lists reach\b/, 'of the shares held'],
  [/\bthe largest sector's share of the equity the holdings lists reach\b/g, 'the largest sector\'s part of the shares held'],
];
/** The cards CON-04 and CON-06 (observations/rules): one stock "at 12% of equity", and two sectors that "together make 60%" of a base the card leaves out. */
const CARD_WORDS: typeof WORDS = [[/% of equity(?=:)/g, '% of the shares held'], [/\btogether make ([\d.]+%)/g, 'together make $1 of the shares held'], [/% of the shares held is held\b/g, '% of the shares held are held']];
const said = (words: typeof WORDS, text: string): string => words.reduce((t, [re, to]) => (typeof to === 'string' ? t.replace(re, to) : t.replace(re, to)), text);
export const onSharesWords = (text: string): string => said(WORDS, text);
/** The words of a scope by its facts; null where no arbitrage fund is held. In a scope whose shares are all those of arbitrage funds the engine is given no company to read
 * (views/cio-pages-vm.ts), and says that no list is on file: the reason Equity Analytics gives stands there. */
function wordsOf(facts: PortfolioFacts): ((text: string) => string) | null {
  if (!onSharesHeld(facts)) return null;
  const equity = facts.detail?.equity;
  if (equity?.kind !== 'missing') return onSharesWords;
  const why = equity.reason.replace('of the scope', 'of the portfolio');
  return (t) => said([[/, 0\.0% is looked through to its companies, and Rs [\d.,]+(?: (?:Cr|lakh))? is not, in [\w,]+ lines? with no company list on file\./g, `, none is read company by company: ${why}.`]],
    onSharesWords(t === equity.reason ? why : t));
}
/** The same over every text of a page's plain data, and over a CIO sheet of the workbook (never a sentence of the analyst's own); as they are where no arbitrage fund is held. */
export const pageOnShares = <T>(facts: PortfolioFacts, x: T): T => { const say = wordsOf(facts); return say ? overTexts(x, say) : x; };
export const sheetOnShares = (facts: PortfolioFacts, t: SheetSpec): SheetSpec => { const say = wordsOf(facts); return say ? overSheet(t, say) : t; };

/** The cards of a run: a card that several lists hold stays one object. */
export function cardsOnShares(c: Composition): Composition {
  const say = <T>(x: T): T => overTexts(x, (t) => said(CARD_WORDS, onSharesWords(t))), seen = new Map<ComposedObservation, ComposedObservation>();
  const card = (x: ComposedObservation): ComposedObservation => {
    const hit = seen.get(x) ?? { ...x, text: say(x.text), pointers: say(x.pointers) };
    seen.set(x, hit);
    return hit;
  };
  const { slide, overflow } = c.narrative;
  return {
    ...c, shown: c.shown.map(card), suppressed: c.suppressed.map(card), qualifiers: c.qualifiers.map(card), swot: say(c.swot),
    narrative: { ...c.narrative, slide: slide.map((g) => ({ ...g, items: g.items.map(card) })), overflow: overflow.map(card) },
  };
}
