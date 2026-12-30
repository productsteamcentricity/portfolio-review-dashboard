// CR-0064 (D462): one scheme is one scheme, whatever its plan or option. The one answer of the new dashboard to "is this the same scheme?".
//
// The files write one scheme in two ways: "X Fund-Reg(G)" and "X Fund(G)-Direct Plan". `fundName` (insights/language/format.ts, the
// current page's code, not changed here) takes one suffix off, so the second stays "X Fund(G)" and a switch of plan read as a sale and
// another fund. Here the suffixes are taken off until nothing changes, with the two marks the fund returns tables add: "(Adjusted)" and a
// hyphen left at the end ("X FOF-(G)-Direct Plan"). tests/unit/match/scheme-key.test.ts reads every name of the tables with it: no two
// different schemes share a key. The names in the sentences are still fundName's (say.ts).
//
// A holdings report writes a scheme its own way ("ICICI Prudential Large Cap Fund - Growth"; the lists: "ICICI Pru Large Cap Fund(G)"). So the
// key of a holding is the key of the listed fund the engine matched it to, where that match is sure; else of its own name, with a bare option at
// the end taken off too ("- Growth", "Reg (G)", "- DP Growth", "- IDCW Payout").

import type { Holding } from '../../model/holding.ts';
import { fundName } from '../../insights/language/format.ts';

const ENDING = /\s*[-,]?\s*(?:\(?(?:reg|regular|dir|direct|rp|dp)(?:\s+plan)?\)?\s*[-,]?\s*)?\(?(?:g|growth|idcw|dividend)(?:\s+\(?(?:option|plan|payout|reinvestment)\)?)?\)?\s*$/i;
/** The option at the end of a name taken off, but only after a hyphen, a bracket or the word "Fund": a fund called "X Growth" keeps its name. */
function withoutEnding(s: string): string {
  const m = ENDING.exec(s), head = m ? s.slice(0, m.index) : '';
  return m && head !== '' && (/[-(]/.test(m[0]) || /\bfund$/i.test(head)) ? head : s;
}

/** A scheme's name without plan and option. */
export function schemeName(name: string): string {
  let s = name.replace(/[\u2013\u2014]/g, () => '-').replace(/\s+/g, ' ').trim();
  for (;;) {
    const t = fundName(withoutEnding(s).replace(/\s*\(adjusted\)\s*$/i, '').replace(/\s*-\s*$/, ''));
    if (t === s) return s;
    s = t;
  }
}
/** The key of a scheme, from a name as a file or a list gives it. */
export const schemeKeyOfName = (name: string): string => schemeName(name).toLowerCase();
/** The key of a holding's scheme: by the listed fund it is matched to, where the match is exact or pinned; else by its own name. */
export function schemeKey(h: Pick<Holding, 'instrumentName'> & { instrument?: Holding['instrument'] }): string {
  const r = h.instrument;
  return schemeKeyOfName(r?.productClass === 'MF' && r.vendorKey && /^(?:exact|pinned)$/.test(r.resolution?.confidence ?? '') ? r.vendorKey : h.instrumentName);
}
