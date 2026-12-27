// CR-0041: the bullets of the Portfolio Observations slide: the ticked items in the owner's order, each followed by the slide of
// this deck that prints its evidence. The reference is the deck's own: the screen and the workbook print the text without it.

import type { CioKind, CioPage1VM } from '../views/cio-pages-vm.ts';
import { cioPrintedText } from '../views/cio-pages-vm.ts';
import { inDeckOrder } from './page1.ts';

/** The slides that print a finding's evidence, the best first, by test; the first of them that is in the deck is named. */
export const EVIDENCE_SLIDES: Readonly<Record<string, readonly string[]>> = {
  overall: ['C-08'],
  'CIO-A1': ['C-17:current', 'C-45'], 'CIO-A2': ['C-17:current', 'C-45'], 'CIO-A3': ['C-15:current'], 'CIO-A4': ['C-21'],
  'CIO-B1': ['C-21'], 'CIO-B3': ['C-15:current'], 'CIO-B4': ['C-11'], 'CIO-B5': ['C-25', 'C-21'],
  'CIO-C2': ['C-21'], 'CIO-C3': ['C-21'], 'CIO-D1': ['C-22'], 'CIO-D2': ['C-19'], 'CIO-E1': ['C-08'], 'CIO-E2': ['C-12'], 'CIO-F1': ['C-16:current'],
  'CIO-H2C': ['C-25'],
};
/** How a sentence names each of those slides. */
export const SLIDE_NAMES: Readonly<Record<string, string>> = {
  'C-08': 'Asset Allocation', 'C-11': 'AMC Allocation', 'C-12': 'IPS Profile Compliance', 'C-15:current': 'Equity Analytics', 'C-16:current': 'Debt Analytics',
  'C-17:current': 'Overlap Matrix', 'C-19': 'Mutual Fund Analysis', 'C-21': 'Portfolio Holdings', 'C-22': 'Performance', 'C-25': 'Portfolio Cost Analysis', 'C-45': 'Mutual Funds: How Many Funds Do the Same Job',
};

/** The findings on a line's share of the whole scope: in a deck of several clients no holdings slide prints it. */
const PER_CLIENT: ReadonlySet<string> = new Set(['CIO-A4', 'CIO-B5', 'CIO-C3']);

export type Bullet = { key: string; kind: CioKind; text: string; edited: boolean; /** " See Overlap Matrix.", or empty when no slide of the deck prints it. */ see: string };
export type ObservationBullets = { bullets: Bullet[]; setAside: Array<{ kind: 'stale' | 'lint' }> };

/** The ticked items as the slide prints them; `slides`: the ids of the slides in this deck; `oneClient`: the scope is one client's
 * book, so a row of the holdings slides is a line of the whole scope (a family's holdings are drawn client by client). */
export function observationBullets(vm: CioPage1VM, clean: (t: string) => boolean, slides: ReadonlySet<string>, oneClient = true): ObservationBullets {
  const setAside: ObservationBullets['setAside'] = [];
  const bullets = inDeckOrder(vm.sections.flatMap((s) => s.items)).filter((i) => i.inDeck).map((i): Bullet => {
    const p = cioPrintedText(i, clean);
    if (p.setAside) setAside.push({ kind: p.setAside });
    const where = i.kind === 'overall' ? 'overall' : i.kind === 'attention' || i.kind === 'right' ? i.testIds[0] ?? '' : '';
    const id = p.edited ? undefined : EVIDENCE_SLIDES[where]?.find((x) => slides.has(x) && (oneClient || x !== 'C-21' || !PER_CLIENT.has(where)));
    return { key: i.key, kind: i.kind, text: p.text, edited: p.edited, see: id ? ` See ${SLIDE_NAMES[id]}.` : '' };
  });
  return { bullets, setAside };
}
