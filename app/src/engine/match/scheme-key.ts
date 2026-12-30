// CR-0064 (D462): one scheme is one scheme, whatever its plan or option. The one answer of the new dashboard to "is this the same scheme?".
//
// The files write one scheme in two ways: "X Fund-Reg(G)" and "X Fund(G)-Direct Plan". `fundName` (insights/language/format.ts, the
// current page's code, not changed here) takes one suffix off, so the second stays "X Fund(G)" and a switch of plan read as a sale and
// another fund. Here the suffixes are taken off until nothing changes, with the two marks the fund returns tables add: "(Adjusted)" and a
// hyphen left at the end ("X FOF-(G)-Direct Plan"). tests/unit/match/scheme-key.test.ts reads every name of the tables with it: no two
// different schemes share a key. Since the join of the deck's pieces the sentences name a fund by schemeName too (say.ts).
//
// A holdings report writes a scheme its own way ("ICICI Prudential Large Cap Fund - Growth"; the lists: "ICICI Pru Large Cap Fund(G)"). So the
// key of a holding is the key of the listed fund the engine matched it to, where that match is sure; else of its own name, with a bare option at
// the end taken off too ("- Growth", "Reg (G)", "- DP Growth", "- IDCW Payout").

import type { Holding } from '../../model/holding.ts';
import { fundName } from '../../insights/language/format.ts';
import owner from '../../../../data/owner/fund-aliases.json' with { type: 'json' };
import { COMPOUNDS, COMPOUNDS_V2, SYN, SYN_V2, withoutFormerly } from './normalize.ts';

/** AMFI's long form of a payout option: "Monthly Payout of Income Distribution cum capital withdrawal option (IDCW)". Plain literals: a built expression would enter the current page's bundle. */
const LONG = /[-\s(]*(?:(?:daily|weekly|fortnightly|monthly|quarterly|half[- ]?yearly|yearly|annual(?:ly)?)[-\s]*)?(?:(?:standard|idcw|payout|re-?investment)[-\s/&]*)*(?:of\s+)?income distribution cum ?capital withdrawal(?:\s+option)?[\s)]*(?:\(idcw\))?\s*(?:\(payout & reinvestment[).]*)?/i;
/** The option at the end of a name, with its plan; a payout option may say how often it pays ("Monthly IDCW", "IDCW Monthly"). */
const ENDING = /\s*[-,]?\s*(?:\(?(?:reg|regular|dir|direct|rp|dp)(?:\s+plan)?\)?\s*[-,]?\s*)?\(?(?:g|growth|(?:(?:daily|weekly|fortnightly|monthly|quarterly|half[- ]?yearly|yearly|annual(?:ly)?)\s+)?(?:idcw|dividend)(?:\s*[-(]?\s*(?:daily|weekly|fortnightly|monthly|quarterly|half[- ]?yearly|yearly|annual(?:ly)?)\)?)?)(?:\s+\(?(?:option|plan|payout|reinvestment)\)?)*\)?\s*$/i;
/** The option at the end of a name taken off, but only after a hyphen, a bracket or the word "Fund": a fund called "X Growth" keeps its name. */
function withoutEnding(s: string): string {
  const m = ENDING.exec(s), head = m ? s.slice(0, m.index) : '';
  return m && head !== '' && (/[-(]/.test(m[0]) || /\bfund$/i.test(head)) ? head : s;
}

/** "X Fund of Fund": the last word is the scheme's own, not the word "Fund" that a name ends with. */
const OF_FUND = /\bof(\s+fund)$/i;
/** A name without plan and option, the endings taken off until nothing changes. `whole`: as a slide prints it, so "X Fund of Fund" keeps its
 * last word, as written ("X Fund of Funds" and "X FoF" never lost theirs); without it, as the key has read every name since CR-0064
 * ("x fund of"), so that the key of no name moves. */
function shortened(name: string, whole: boolean): string {
  let s = name.replace(/[\u2013\u2014]/g, () => '-').replace(/\s+/g, ' ').replace(LONG, ' - IDCW ').trim();
  for (;;) {
    const u = withoutEnding(s).replace(/\s*\(adjusted\)\s*$/i, '').replace(/\s*-\s*$/, '');
    const t = `${fundName(u)}${whole ? OF_FUND.exec(u)?.[1] ?? '' : ''}`;
    if (t === s) return s;
    s = t;
  }
}
/** A scheme's name without plan and option, as a slide prints it. */
export function schemeName(name: string): string { return shortened(name, true); }
const canon = (w: string): string => { const x = SYN_V2.get(w) ?? w; return SYN.get(x) ?? x; };
/** The words of a scheme's name as its key: a former name keeps its own. The lists shorten words ("ICICI Pru", "Corp Bond", "Fin Serv Opp"), and a name no listed fund answers for
 * sure (a Direct plan the analyst types) writes them in full, so each word is read by the matcher's own spellings. No word is left out but "and" (and "Debt" of "Banking and PSU Debt"), and a word written twice stays twice. */
function wordsKey(name: string): string {
  const s = shortened(withoutFormerly(name), false).toLowerCase();
  let t = ` ${s.replace(/s&p(?= *bse)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/([a-z])([0-9])/g, '$1 $2').trim()} `;
  for (const [from, to] of [...COMPOUNDS, ...COMPOUNDS_V2]) t = t.split(` ${from} `).join(` ${to} `);
  return t.trim().split(' ').filter((w) => w !== 'and').map(canon).join(' ') || s;
}
let former: Map<string, string> | null = null; // at the first call: nothing runs at the top level
/** The key of a scheme, from a name as a file or a list gives it; a former name the owner's table lists (the matcher's own, owner-aliases.ts) has the key of the scheme's present name. */
export function schemeKeyOfName(name: string): string {
  former ??= new Map(owner.aliases.map((a) => [wordsKey(a.oldName), wordsKey(a.regular)]));
  const key = wordsKey(name);
  return former.get(key) ?? key;
}
/** The key of a holding's scheme: by the listed fund it is matched to, where the match is exact or pinned; else by its own name. A match that is only
 * proposed settles one thing: that the "Growth" at the end of a name without the word Fund ("X Money Market Growth") is the option. */
export function schemeKey(h: Pick<Holding, 'instrumentName'> & { instrument?: Holding['instrument'] }): string {
  const r = h.instrument, listed = r?.productClass === 'MF' ? r.vendorKey : undefined, how = r?.resolution?.confidence;
  if (r && r.productClass !== 'MF') return `${r.productClass}|${schemeKeyOfName(h.instrumentName)}`; // a portfolio service or a share is no mutual fund, though their names say the same words
  if (!listed) return schemeKeyOfName(h.instrumentName);
  if (how === 'exact' || how === 'pinned') return schemeKeyOfName(listed);
  const asOption = how === 'proposed' ? schemeKeyOfName(h.instrumentName.replace(/\s+growth\s*$/i, () => ' - Growth')) : null;
  return asOption !== null && asOption === schemeKeyOfName(listed) ? asOption : schemeKeyOfName(h.instrumentName);
}
