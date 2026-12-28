// CR-0051: how the paragraphs of the Portfolio Observations connect. The page is one argument: a paragraph that rests on an earlier one says
// so. A connective is put before a paragraph's finding only when a paragraph it points back to is printed earlier on the slides, in the
// rules' own words: beside an analyst's edit, or with nothing to point to, the paragraph opens as it stands on the screen.

import type { KindId } from './kinds.ts';
import type { Tag } from './say.ts';

type Link = { after: readonly KindId[]; say: string; /** Of the paragraph itself, and of the earlier one it points to. */ when?: (own: Paragraph, before: Paragraph) => boolean };
/** kind: a strength is right; tag: which wording of the rule it is. The words themselves are never read. */
type Paragraph = { id: string; text: string; edited: boolean; kind: string; tag: Tag | null };
const DUPLICATION: readonly KindId[] = ['CIO-A1', 'CIO-A2', 'CIO-A3'];
/** Duplication explains a result close to the index, not one below it. */
const REASON: Link = { after: ['OBS-FEES'], say: 'The structure points to the reason:', when: (_own, before) => before.tag === 'index-like' };
export const LINKS: Partial<Readonly<Record<KindId, readonly Link[]>>> = {
  'CIO-A1': [REASON], 'CIO-A2': [REASON], 'CIO-A3': [REASON],
  'OBS-SLEEVE': [{ after: DUPLICATION, say: 'The evidence is clearest by category:' }],
  'OBS-LABELS': [{ after: DUPLICATION, say: 'The duplication extends beyond one category:' }],
  'CIO-C2': [{ after: DUPLICATION, say: 'The overlap is not limited to the funds:', when: (own) => own.tag === 'duplicate' }],
  'CIO-A4': [{ after: DUPLICATION, say: 'Position sizes show the same pattern:' }],
  'CIO-B4': [{ after: DUPLICATION, say: 'The number of funds does not spread manager risk either:', when: (own) => own.tag === 'house' }],
  'OBS-HOUSE': [{ after: ['CIO-B4'], say: 'One AMC appears in several of these findings:' }],
  'CIO-B5': [{ after: ['CIO-B4'], say: 'A single position adds to this:', when: (own, before) => own.tag === 'over-limit' && before.tag === 'house' }],
  'CIO-B1': [{ after: ['CIO-B5', 'CIO-B4'], say: 'The look-through adds a further concentration:', when: (own) => own.kind === 'attention' }],
  overall: [{ after: ['CIO-B1', 'CIO-B5', 'CIO-B4'], say: 'The concentration is not offset by debt:', when: (own, before) => own.tag === 'no-cushion' && before.kind === 'attention' }],
  'CIO-E1': [{ after: ['overall'], say: 'The equity risk is also larger than it appears:', when: (_own, before) => before.tag === 'no-cushion' }],
  'OBS-DEBT': [{ after: ['overall'], say: 'The lack of a cushion is partly offset:', when: (_own, before) => before.tag === 'no-cushion' }],
  'OBS-SOURCE': [{ after: ['OBS-RETURN', 'OBS-FEES'], say: 'Within this result,' }],
  'CIO-D1': [{ after: DUPLICATION, say: 'Fund selection has not compensated for this in every case:' }],
  'OBS-TRAIL': [{ after: ['CIO-D1'], say: 'The result since purchase shows the same weakness:' }],
  'OBS-GAPS': [{ after: DUPLICATION, say: 'More funds have not brought more asset classes:' }],
  'OBS-PRINCIPLE': [{ after: DUPLICATION, say: 'These findings point in one direction:' }],
  'OBS-PLAN': [{ after: ['OBS-PRINCIPLE'], say: 'Measured against this,' }],
};
/** The words a finding of the rules can open with that are no name: written small after a connective. */
const OPENER = /^(?:A|An|The|All|Fund|Fund-house|Different|Duplication|Limited|Effective|Several|Many|Exposure|One|Two|Three|Four|Five|Six|Seven|Eight|Nine)\b/;
const small = (t: string): string => (OPENER.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/** The paragraphs in the order printed, each with its connective where it has one. */
export function connected<T extends Paragraph>(items: readonly T[]): T[] {
  const used = new Set<string>();
  return items.map((x, i) => {
    if (x.edited) return x;
    for (const l of LINKS[x.id as KindId] ?? []) {
      const before = items.slice(0, i).find((y) => !y.edited && (l.after as readonly string[]).includes(y.id) && (l.when?.(x, y) ?? true));
      if (before && !used.has(l.say)) { used.add(l.say); return { ...x, text: `${l.say} ${small(x.text)}` }; }
    }
    return x;
  });
}
/** A printed paragraph as the rules wrote it, without its connective. */
export function unconnected(t: string): string {
  const say = Object.values(LINKS).flat().map((l) => l!.say).find((x) => t.startsWith(`${x} `));
  return say === undefined ? t : t.slice(say.length + 1).replace(/^./, (c) => c.toUpperCase());
}
