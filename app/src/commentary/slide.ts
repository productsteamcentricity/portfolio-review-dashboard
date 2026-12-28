// CR-0041: the bullets of the Portfolio Observations slide: the ticked items in the owner's order, each followed by the slide of
// this deck that prints its evidence. The reference is the deck's own: the screen and the workbook print the text without it.

import type { CioKind, CioPage1VM } from '../views/cio-pages-vm.ts';
import { cioPrintedText } from '../views/cio-pages-vm.ts';
import { inDeckOrder, kindIdOf, leadItem, type SaidOf } from './page1.ts';
import { connected } from './argument.ts';
import { kindOf, type Part } from './kinds.ts';
import { joinList, tagOf, type Tag } from './say.ts';
import { slidesOfFacts } from './sources.ts';

/** For a text with no figures of the rules' own (the engine's sentence): the slides that print its evidence, by test, the best first. */
export const EVIDENCE_SLIDES: Readonly<Record<string, readonly string[]>> = {
  overall: ['C-08'],
  'CIO-A1': ['C-17:current', 'C-45'], 'CIO-A2': ['C-17:current', 'C-45'], 'CIO-A3': ['C-18'], 'CIO-A4': ['C-21'],
  'CIO-B1': ['C-15:current'], 'CIO-B3': ['C-15:current'], 'CIO-B4': ['C-11'], 'CIO-B5': ['C-21'],
  'CIO-C2': ['C-21'], 'CIO-C3': ['C-21'], 'CIO-D1': ['C-22'], 'CIO-D1P': ['C-22'], 'CIO-D2': ['C-19'], 'CIO-E1': ['C-08'], 'CIO-E2': ['C-12'], 'CIO-F1': ['C-16:current'],
  'CIO-H2C': ['C-25', 'C-12'],
};
/** How a sentence names each of those slides. */
export const SLIDE_NAMES: Readonly<Record<string, string>> = {
  'C-08': 'Asset Allocation', 'C-11': 'AMC Allocation', 'C-12': 'IPS Profile Compliance', 'C-15:current': 'Equity Analytics', 'C-16:current': 'Debt Analytics',
  'C-17:current': 'Overlap Matrix', 'C-18': 'Mutual Fund Analysis', 'C-19': 'Mutual Fund Analysis', 'C-21': 'Portfolio Holdings', 'C-22': 'Performance', 'C-24': 'Contributors and Laggards', 'C-25': 'Portfolio Cost Analysis', 'C-27': 'Portfolio Actions',
  'C-45': 'Mutual Funds: How Many Funds Do the Same Job',
};

/** "Equity Analytics and Overlap Matrix"; a title with an "and" of its own goes last, after a comma. */
const joined = (names: readonly string[]): string => {
  const own = (n: string): boolean => n.includes(' and ');
  const xs = [...names].sort((a, b) => Number(own(a)) - Number(own(b)));
  return xs.length === 2 && own(xs[1]!) ? `${xs[0]}, and ${xs[1]}` : joinList(xs);
};

export type Bullet = { key: string; kind: CioKind; /** kinds.ts. */ id: string; /** Which wording of the rule it is (say.ts). */ tag: Tag | null; /** The headed part of the page it stands in. */ part: Part; text: string; edited: boolean; /** " Refer to Overlap Matrix.", or empty when no slide of the deck prints it. */ see: string };
export type ObservationBullets = { bullets: Bullet[]; setAside: Array<{ kind: 'stale' | 'lint' }> };

/** The ticked items as the slide prints them; `slides`: the ids of the slides in this deck; `said`: the figures of each text
 * (page1.ts saidOf): the slides named are the ones that print them. */
export function observationBullets(vm: CioPage1VM, clean: (t: string) => boolean, slides: ReadonlySet<string>, said: SaidOf = new Map()): ObservationBullets {
  const setAside: ObservationBullets['setAside'] = [];
  // the lead is of the items printed, so that one the analyst unticks opens no page
  const items = inDeckOrder(vm.sections.flatMap((s) => s.items).filter((i) => i.inDeck), said), lead = leadItem(items, said);
  const bullets = items.map((i): Bullet => {
    const p = cioPrintedText(i, clean);
    if (p.setAside) setAside.push({ kind: p.setAside });
    const where = i.kind === 'overall' ? 'overall' : i.kind === 'attention' || i.kind === 'right' ? i.testIds[0] ?? '' : '';
    const facts = said.get(p.text);
    const ids = p.edited ? [] : facts ? slidesOfFacts(facts, slides) : (EVIDENCE_SLIDES[where] ?? []).filter((x) => slides.has(x)).slice(0, 1);
    const names = [...new Set(ids.flatMap((x) => (SLIDE_NAMES[x] === undefined ? [] : [SLIDE_NAMES[x]])))];
    const id = kindIdOf(i);
    return { key: i.key, kind: i.kind, id, tag: p.edited ? null : tagOf(facts), part: i === lead ? 'structure' : i.kind === 'confirm' || i.kind === 'nothing' ? 'direction' : kindOf(id).part, text: p.text, edited: p.edited, see: names.length > 0 ? ` Refer to ${joined(names)}.` : '' };
  });
  return { bullets: connected(bullets), setAside };
}
