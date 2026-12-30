// CR-0064 (D462): one scheme is one scheme, whatever its plan or option. The one answer of the new dashboard to "is this the same scheme?".
//
// The files write one scheme in two ways: "X Fund-Reg(G)" and "X Fund(G)-Direct Plan". `fundName` (insights/language/format.ts, the
// current page's code, not changed here) takes one suffix off, so the second stays "X Fund(G)" and a switch of plan read as a sale and
// another fund. Here the suffixes are taken off until nothing changes, with the two marks the fund returns tables add: "(Adjusted)" and a
// hyphen left at the end ("X FOF-(G)-Direct Plan"). tests/unit/match/scheme-key.test.ts reads every name of the tables with it: no two
// different schemes share a key. The names in the sentences are still fundName's (say.ts).

import { fundName } from '../../insights/language/format.ts';

/** A scheme's name without plan and option. */
export function schemeName(name: string): string {
  let s = name.replace(/[\u2013\u2014]/g, () => '-').replace(/\s+/g, ' ').trim();
  for (;;) {
    const t = fundName(s.replace(/\s*\(adjusted\)\s*$/i, '').replace(/\s*-\s*$/, ''));
    if (t === s) return s;
    s = t;
  }
}
/** The key of a scheme, from a name as a file gives it. */
export const schemeKeyOfName = (name: string): string => schemeName(name).toLowerCase();
