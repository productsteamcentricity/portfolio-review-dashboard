// CR-0041: the bullets of the Portfolio Observations slide: the ticked items in the owner's order. CR-0061: a bullet is its text and
// nothing after it: the slide, the screen and the workbook print one text (the "Refer to <slide>." that followed it on the slide is gone).

import type { CioKind, CioPage1VM } from '../views/cio-pages-vm.ts';
import { cioPrintedText } from '../views/cio-pages-vm.ts';
import { inDeckOrder, kindIdOf, leadItem, type SaidOf } from './page1.ts';
import { connected } from './argument.ts';
import { kindOf, type Part } from './kinds.ts';
import { tagOf, type Tag } from './say.ts';

export type Bullet = { key: string; kind: CioKind; /** kinds.ts. */ id: string; /** Which wording of the rule it is (say.ts). */ tag: Tag | null; /** The headed part of the page it stands in. */ part: Part; text: string; edited: boolean };
export type ObservationBullets = { bullets: Bullet[]; setAside: Array<{ kind: 'stale' | 'lint' }> };

/** The ticked items as the slide prints them; `said`: the figures of each text (page1.ts saidOf), for the lead and the wording. */
export function observationBullets(vm: CioPage1VM, clean: (t: string) => boolean, said: SaidOf = new Map()): ObservationBullets {
  const setAside: ObservationBullets['setAside'] = [];
  // the lead is of the items printed, so that one the analyst unticks opens no page
  const items = inDeckOrder(vm.sections.flatMap((s) => s.items).filter((i) => i.inDeck), said), lead = leadItem(items, said);
  const bullets = items.map((i): Bullet => {
    const p = cioPrintedText(i, clean);
    if (p.setAside) setAside.push({ kind: p.setAside });
    const facts = said.get(p.text);
    const id = kindIdOf(i);
    return { key: i.key, kind: i.kind, id, tag: p.edited ? null : tagOf(facts), part: i === lead ? 'structure' : i.kind === 'confirm' || i.kind === 'nothing' ? 'direction' : kindOf(id).part, text: p.text, edited: p.edited };
  });
  return { bullets: connected(bullets), setAside };
}
