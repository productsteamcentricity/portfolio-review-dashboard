// CR-0075: a scheme name the app cannot match: the nearest names of its own lists, offered to the analyst.
//
// The owner's matching rule (instrument.ts, pms.ts; resolve-holdings.ts asks them) stays as it is and stays the only judge.
// Nothing here matches a holding. For a name that rule refused, this module mends ONE slip of the pen in it, the way the lists
// spell the word, and asks the same rule about the name so mended; what the rule then takes is offered, and the analyst's click
// decides. A name the rule refuses for another reason (another fund, another index, a scheme the lists lack) stays refused.
// That rule passes over a word no list knows, so a slip in the one word that tells two funds of a house apart can leave the name
// with the other fund ("X Larg & Mid Cap Fund" with "X Midcap Fund"). Such a match stays too, and the fund of the mended name is
// offered beside it (`now`).
//
// A slip is, in one word that no list, synonym or alias knows: a letter too many, a letter missing, a wrong letter, or two neighbours
// the wrong way round (one of the two spellings has four letters or more: "Gol" for "Gold"); two of these in a word that has eight
// letters or more in the list; or, in words the lists know too, a space too many or too few ("Blue chip", "Focusedequity"), the "s" of a
// plural ("Business Cycle" for "Business Cycles") or a letter written twice or once ("Focussed" for "Focused"). Numbers and roman numerals
// are never touched (a year, an index, a series), and a word the lists know is otherwise never read as another one ("Health" is not a slip
// for "Wealth"). A name with a second slip gets no offer.
// What the mended name and the list's name must share besides, both ways: every word that says something (the house's own, "Fund",
// the plan and the option apart), every number and index family, so that the slip is all that differs; and the plan: a Direct plan is
// offered only a name of the Direct list, and where the lists hold the Regular plan alone that is said, not offered.
//
// A confirmed name is the file's own name with that word respelt: plan, option and form stay as the file has them. So the review is
// the one of a file that spells the word right: the name is replaced before every reader (respeller), in the portfolio file, the
// transactions file and the capital gains report, whose names carry the same slip or do not. Pure: the caller keeps the files as they were read.

import type { Holding } from '../../model/holding.ts';
import type { HoldingId, ProductClass } from '../../model/ids.ts';
import type { LoadedBaseFile } from '../../model/review.ts';
import type { IrrFileImport, Transaction } from '../../model/transactions.ts';
import type { CgImport } from '../../ingest/capital-gains.ts';
import { normaliseLabel } from '../ids.ts';
import { BLOCKS, EXACT_ONLY, PINS } from './name-lists.ts';
import { bigNumbers, houseWords, indexFamilies, matchInstrumentDetail, type TokenCache } from './instrument.ts';
import { COMPOUNDS, COMPOUNDS_V2, JUNK, SYN, SYN_V2, normalize, normalizeV2 } from './normalize.ts';
import { pmsTok, pmsTokEq } from './pms.ts';
import { resolveHoldings, type HoldingMatch, type MatchContext, type MatchReport } from './resolve-holdings.ts';

/** The classes whose names are looked up in a list of schemes (a share goes by its ISIN and its company's name). */
export type NearRoute = 'MF' | 'SIF' | 'AIF' | 'PMS';
const ROUTES: readonly NearRoute[] = ['MF', 'SIF', 'AIF', 'PMS'];

/** One slip mended: the word as the file writes it, as the lists spell it, and the file's name with it. */
export type Mend = { from: string; to: string; name: string };
export type NearOffer = Mend & {
  /** The list's name that the owner's rule takes for the mended name (for a Direct plan, the Direct list's). */
  key: string;
  /** Taken by an approved alias of the owner's list (a scheme renamed since): the word is the alias's, not the list's. */
  alias: boolean;
};
/** One name the app could not match, or matched past a word it does not know, whatever the number of its rows and accounts: one question. */
export type NearName = {
  id: string;
  /** The name as the file writes it. */
  file: string;
  route: NearRoute;
  /** Its holdings, those already matched by an identifier or a certain name apart. */
  holdingIds: HoldingId[];
  /** The fund the rule matched the name to as it is written; null where it matched none. */
  now: string | null;
  /** Nearest first, at most three. */
  offers: NearOffer[];
  /** The lists hold the fund of that spelling in the other plan only: said, not offered. */
  otherPlan: { key: string; from: string; to: string; plan: 'Regular' | 'Direct' } | null;
};
export const MOST_OFFERS = 3;

/** What the analyst confirmed for one name of the file, and the holdings it matched by it. `amc`: their house words, which another file may leave out. */
export type ConfirmedName = NearOffer & { file: string; holdingIds: readonly HoldingId[]; amc: string };
/** By nameId of the file's name. */
export type ConfirmedNames = Readonly<Record<string, ConfirmedName>>;
export const NO_CONFIRMED_NAMES: ConfirmedNames = Object.freeze({});
export const nameId = (name: string): string => normaliseLabel(name);

// ---------------------------------------------------------------------------------------------------------------
// The words

const LONG_WORD = 8;
const LEAST_LETTERS = 4;
/** A roman numeral, and no word of its letters ("icici", "mid"). */
const ROMAN = /^(?=[ivxlcdm])m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/;

/**
 * The number of slips between two words, at most `most` (else null): a letter added, left out or changed, or two neighbours
 * swapped, each one slip (optimal string alignment).
 */
export function slips(a: string, b: string, most: number): number | null {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > most) return null;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_x, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
      if (d < least) least = d;
    }
    if (least > most) return null;
    before = last;
    last = row;
  }
  return last[b.length]! <= most ? last[b.length]! : null;
}

type Word = { text: string; low: string; at: number; end: number };
const lettersOf = (name: string): Word[] => [...name.matchAll(/[A-Za-z]+/g)].map((m) => ({ text: m[0], low: m[0].toLowerCase(), at: m.index, end: m.index + m[0].length }));

/** The words of the lists: `known`, every word that is no slip; `spelt`, for each class, the words of its lists as the lists write them. */
export type NearWords = { known: ReadonlySet<string>; spelt: Readonly<Record<NearRoute, ReadonlyMap<string, string>>> };

/** The words the normalisers and the approved name lists know beside the lists' own. */
const RULE_WORDS: readonly string[] = [...JUNK, ...SYN.keys(), ...SYN.values(), ...SYN_V2.keys(), ...SYN_V2.values(), ...[...COMPOUNDS, ...COMPOUNDS_V2].flat().flatMap((x) => x.split(' '))];

/** `lists`: the names of each class, the Direct plans' beside the Regular ones; `aliases`: the old names of the owner's list. */
export function nearWords(lists: Readonly<Record<NearRoute, readonly string[]>>, aliases: readonly string[] = []): NearWords {
  const known = new Set<string>(RULE_WORDS);
  const spelt = {} as Record<NearRoute, ReadonlyMap<string, string>>;
  for (const n of [...aliases, ...[...PINS, ...BLOCKS, ...EXACT_ONLY].map((x) => x.key)]) for (const w of lettersOf(n)) known.add(w.low);
  for (const route of ROUTES) {
    const forms = new Map<string, Map<string, number>>();
    for (const n of lists[route]) {
      for (const w of lettersOf(n)) {
        known.add(w.low);
        const f = forms.get(w.low) ?? new Map<string, number>();
        f.set(w.text, (f.get(w.text) ?? 0) + 1);
        forms.set(w.low, f);
      }
    }
    // the way the lists write a word most often; a long form the normaliser knows ("Opportunities") is one of their words too
    const words = new Map([...forms].map(([low, f]) => [low, [...f].sort((a, b) => b[1] - a[1])[0]![0]] as const));
    for (const w of RULE_WORDS) if (w.length >= LEAST_LETTERS && !words.has(w)) words.set(w, w[0]!.toUpperCase() + w.slice(1));
    spelt[route] = words;
  }
  return { known, spelt };
}

/** The list's spelling in the letters of the file's word: all capitals where the file writes capitals. */
const inTheFilesLetters = (file: string, list: string): string => (file.length > 1 && file === file.toUpperCase() ? list.toUpperCase() : list);

/** Words of a file's name that tell no scheme from another: a scheme of the lists is known without them. */
const SAYS_NOTHING: ReadonlySet<string> = new Set(['fund', 'mutual', 'mf', 'scheme', 'cumulative', 'standard', 'dir', 'gr']);

/** A word with one of its letters written twice, or once where it is twice. */
const twice = (w: string): string[] => [...w].map((c, i) => w.slice(0, i) + (w[i + 1] === c ? '' : c) + w.slice(i + (w[i + 1] === c ? 1 : 0)));

/** Every single slip of a name mended, the nearest spelling first: `slips` 0 is a space, the "s" of a plural or a doubled letter alone. */
export function mendsOf(name: string, route: NearRoute, words: NearWords): Array<Mend & { slips: number }> {
  const ws = lettersOf(name), spelt = words.spelt[route], out: Array<Mend & { slips: number }> = [];
  const put = (at: number, end: number, to: string, n: number): void => {
    const from = name.slice(at, end), spelling = inTheFilesLetters(from, to);
    out.push({ from, to: spelling, name: name.slice(0, at) + spelling + name.slice(end), slips: n });
  };
  ws.forEach((w, i) => {
    const next = ws[i + 1];
    if (next && /^[ -]$/.test(name.slice(w.end, next.at))) {
      const one = w.low + next.low;
      if (one.length > LEAST_LETTERS && spelt.has(one)) put(w.at, next.end, spelt.get(one)!, 0);
    }
    const plural = w.low.length < LEAST_LETTERS ? undefined : spelt.get(`${w.low}s`) ?? (w.low.endsWith('s') ? spelt.get(w.low.slice(0, -1)) : undefined);
    if (plural !== undefined) put(w.at, w.end, plural, 0);
    for (const t of w.low.length < LEAST_LETTERS ? [] : twice(w.low)) if (spelt.has(t)) put(w.at, w.end, spelt.get(t)!, 0);
    if (w.low.length < LEAST_LETTERS - 1 || words.known.has(w.low) || ROMAN.test(w.low)) return;
    for (let k = 2; k <= w.low.length - 2; k++) {
      const a = spelt.get(w.low.slice(0, k)), b = spelt.get(w.low.slice(k));
      if (a !== undefined && b !== undefined) put(w.at, w.end, `${a} ${b}`, 0);
    }
    for (const [low, form] of spelt) {
      if (w.low.length + low.length < 2 * LEAST_LETTERS - 1 || ROMAN.test(low)) continue;
      const n = slips(w.low, low, low.length >= LONG_WORD ? 2 : 1);
      if (n !== null) put(w.at, w.end, form, n);
    }
  });
  return out.sort((a, b) => a.slips - b.slips);
}

// ---------------------------------------------------------------------------------------------------------------
// The offers

/** The words of the fund house the file gives a holding (its AMC column). */
const houseOf = (hs: readonly Holding[]): ReadonlySet<string> => new Set(hs.flatMap((h) => lettersOf(h.amcLabel ?? '').map((w) => w.low)).filter((w) => !SAYS_NOTHING.has(w)));
/** Two houses can be one letter apart: the mend that spells the house as the file's own AMC column does comes first. */
const houseFirst = <T extends Mend>(mends: readonly T[], house: ReadonlySet<string>): T[] => {
  const own = (m: Mend): boolean => lettersOf(m.to).every((w) => house.has(w.low));
  return [...mends.filter(own), ...mends.filter((m) => !own(m))];
};

/** The plan a name states, and a word that is a slip for "Direct" read as Direct: such a name is never taken for a Regular one. */
function planOf(name: string, known: ReadonlySet<string>): 'Direct' | 'Regular' | null {
  const ws = lettersOf(name).map((w) => w.low);
  if (ws.some((w) => w === 'direct' || w === 'dir' || (!known.has(w) && w.length >= LEAST_LETTERS && slips(w, 'direct', 1) !== null))) return 'Direct';
  return ws.some((w) => w === 'regular' || w === 'reg') ? 'Regular' : null;
}

/** The numbers of a name, single digits and roman numerals included (a year, an index, a series). */
const numbersOf = (name: string): string => (name.toLowerCase().match(/[0-9]+|\b(?:i{1,3}|iv|v|vi{1,3}|ix|x)\b/g) ?? []).sort().join(' ');

/** The mended name and the list's name say the same scheme beside their spelling: the same numbers and index families, both ways. */
function sameNumbers(name: string, key: string): boolean {
  const a = normalizeV2(name), b = normalizeV2(key);
  return indexFamilies(a) === indexFamilies(b) && bigNumbers(a) === bigNumbers(b) && numbersOf(a.join(' ')) === numbersOf(b.join(' '));
}

/** Every word of either name that says something is in the other: with the slip mended nothing else differs. The house's words are left
 * out, for a file may write them short or not at all. */
function sameWords(name: string, key: string, h: Holding, route: NearRoute, ctx: NearContext): boolean {
  const keys = ctx.match.universes[route]!.keys, cache = cacheOf(ctx, `v2 ${route}`);
  if (cache.size === 0) for (const k of keys) cache.set(k, normalizeV2(k));
  const a = normalizeV2(name), b = normalizeV2(key), skip = new Set([...SAYS_NOTHING, ...normalizeV2(h.amcLabel ?? ''), ...(houseWords(keys, cache).get(b[0] ?? '') ?? [])]);
  const all = (xs: string[], ys: string[]): boolean => xs.every((x) => skip.has(x) || ys.includes(x));
  return all(a, b) && all(b, a);
}

/** A PMS name: every word of either has its equal in the other (the live rule takes the best of several with two in common). */
const samePms = (name: string, key: string): boolean => {
  const a = pmsTok(name), b = pmsTok(key), all = (xs: string[], ys: string[]): boolean => xs.every((x) => ys.some((y) => pmsTokEq(x, y)));
  return all(a, b) && all(b, a);
};

/** The Direct plans' names of a class, by the class (views and stores give the page's lists; absent: none is known). */
export type DirectLists = Partial<Record<ProductClass, readonly string[]>>;

export type NearContext = { match: MatchContext; words: NearWords; direct: DirectLists; caches: Map<string, TokenCache> };
function cacheOf(ctx: NearContext, id: string): TokenCache {
  const c = ctx.caches.get(id) ?? new Map<string, string[]>();
  ctx.caches.set(id, c);
  return c;
}

export function nearContext(match: MatchContext, direct: DirectLists): NearContext {
  const of = (route: NearRoute): readonly string[] => [...(match.universes[route]?.keys ?? []), ...(direct[route] ?? [])];
  const aliases = [...(match.options.ownerAliases?.byKey.values() ?? [])].map((a) => a.oldName);
  return { match, words: nearWords({ MF: of('MF'), SIF: of('SIF'), AIF: of('AIF'), PMS: of('PMS') }, aliases), direct, caches: new Map() };
}

/** What the owner's rule says of a holding under another name: the list's name, or null; exactly what it will say once the name is confirmed. */
function taken(h: Holding, name: string, route: NearRoute, ctx: NearContext): { key: string; renamed: boolean } | null {
  const e = resolveHoldings([{ ...h, instrumentName: name }], ctx.match).report.entries[0];
  const key = e?.ref?.vendorKey;
  return e === undefined || e.route !== route || key === undefined ? null : { key, renamed: e.ref!.resolution.method === 'alias-pin' };
}

/** The Direct list's name of the same scheme, by the owner's rule over that list. */
function directKey(name: string, route: NearRoute, ctx: NearContext): string | null {
  const keys = ctx.direct[route];
  if (!keys || keys.length === 0) return null;
  return matchInstrumentDetail(name, '', keys, cacheOf(ctx, `direct ${route}`), ctx.match.options).key;
}

/** Whether a name can be asked about: a class with a list, and matched to nothing, or by a name that differs from the list's. */
const open = (e: HoldingMatch): boolean => e.route !== 'other' && e.route !== 'STOCK'
  && (e.ref?.vendorKey === undefined || (e.ref.resolution.method === 'name-match' && e.ref.resolution.confidence !== 'exact'));

/**
 * The names the report left unmatched, each with the nearest names of the lists (a name with none has no offer; it is still in the list),
 * and the names it matched to one fund that name another once their slip is mended.
 */
export function nearNames(report: MatchReport, holdings: readonly Holding[], ctx: NearContext): NearName[] {
  const byId = new Map(holdings.map((h) => [h.id, h] as const)), groups = new Map<string, { route: NearRoute; own: Holding[]; now: Array<string | null>; mixed: boolean }>();
  for (const e of report.entries) {
    const h = byId.get(e.holdingId);
    if (!h || !open(e)) continue;
    const now = e.ref?.vendorKey ?? null, route = e.route as NearRoute, g = groups.get(nameId(h.instrumentName));
    if (g) { g.own.push(h); g.now.push(now); g.mixed ||= g.route !== route; }
    else groups.set(nameId(h.instrumentName), { route, own: [h], now: [now], mixed: false });
  }
  return [...groups].flatMap(([id, g]): NearName[] => {
    const file = g.own[0]!.instrumentName, offers: NearOffer[] = [];
    let otherPlan: NearName['otherPlan'] = null;
    const plan = planOf(file, ctx.words.known);
    for (const m of g.mixed || ctx.match.universes[g.route] === undefined ? [] : houseFirst(mendsOf(file, g.route, ctx.words), houseOf(g.own))) {
      if (offers.length === MOST_OFFERS) break;
      if (mendsOf(m.name, g.route, ctx.words).some((x) => x.slips > 0)) continue; // a second slip: the name says too little
      // every row and account of the name must be taken, and by one fund: a click matches them all
      const hits = g.own.map((h) => taken(h, m.name, g.route, ctx)), hit = hits[0];
      if (!hit || hits.some((x) => x?.key !== hit.key) || g.now.every((k) => k === hit.key)) continue;
      // a renamed scheme is the owner's list's word, as for a name spelt right
      if (!hit.renamed && !(sameNumbers(m.name, hit.key) && (g.route === 'PMS' ? samePms(m.name, hit.key) : sameWords(m.name, hit.key, g.own[0]!, g.route, ctx)))) continue;
      const listed = planOf(hit.key, ctx.words.known), own = plan === 'Direct' && listed !== 'Direct' ? directKey(m.name, g.route, ctx) : hit.key;
      if (own === null && (g.route === 'MF' || g.route === 'SIF')) { otherPlan ??= { key: hit.key, from: m.from, to: m.to, plan: 'Regular' }; continue; }
      if (plan === 'Regular' && listed === 'Direct') { otherPlan ??= { key: hit.key, from: m.from, to: m.to, plan: 'Direct' }; continue; }
      const key = own ?? hit.key;
      if (!offers.some((o) => o.key === key)) offers.push({ from: m.from, to: m.to, name: m.name, key, alias: hit.renamed });
    }
    const now = g.now.find((k) => k !== null) ?? null;
    if (offers.length === 0 && !g.now.includes(null)) return [];
    return [{ id, file, route: g.route, holdingIds: g.own.map((h) => h.id), now, offers, otherPlan: offers.length > 0 ? null : otherPlan }];
  });
}

/** A matched file with the nearest names beside the names that matched nothing. A failure here leaves them out: it never touches a match. */
export function withNearNames<T extends { loaded: LoadedBaseFile; report: MatchReport | null }>(m: T, context: () => NearContext | null): T {
  const report = m.report;
  if (!report || report.failed !== undefined || !report.entries.some(open)) return m;
  try {
    const ctx = context();
    return ctx === null ? m : { ...m, report: { ...report, near: nearNames(report, m.loaded.base.holdings, ctx) } };
  } catch {
    return m;
  }
}

/** The record of a click: what the analyst confirmed for one name of the file. */
export function confirmedName(n: NearName, offer: NearOffer, holdings: readonly Holding[]): ConfirmedName {
  const ids = new Set(n.holdingIds);
  return { ...offer, file: n.file, holdingIds: n.holdingIds, amc: [...new Set(holdings.filter((h) => ids.has(h.id)).flatMap((h) => normalize(h.amcLabel ?? '')))].join(' ') };
}

// ---------------------------------------------------------------------------------------------------------------
// The names respelt, before every reader

/** The words that tell one scheme from another, without the house's own (another file may leave the house out). */
const schemeWords = (name: string, house: ReadonlySet<string>): string => normalize(name).filter((w) => !SAYS_NOTHING.has(w) && !house.has(w)).sort().join(' ');

/**
 * The confirmed spelling of any name of any file: the same name (spacing and case apart) is the confirmed one; another form of the
 * same scheme with the same slip ("X Stategy Fund Direct Growth" of a registrar) has that word respelt; every other name is as it was.
 */
export function respeller(names: ConfirmedNames): (name: string) => string {
  const all = Object.values(names).map((c) => {
    const house = new Set(c.amc.split(' ').filter((w) => w !== ''));
    return { ...c, house, id: nameId(c.file), words: schemeWords(c.file, house), at: new RegExp(`(?<![A-Za-z])${c.from.split(/[ -]/).join('[ -]')}(?![A-Za-z])`, 'gi') };
  });
  return (name) => {
    const id = nameId(name), same = all.find((c) => c.id === id);
    if (same) return same.name;
    const form = all.find((c) => c.words !== '' && name.search(c.at) >= 0 && schemeWords(name, c.house) === c.words);
    return form ? name.replace(form.at, (w) => inTheFilesLetters(w, form.to)) : name;
  };
}

/** The transactions with the confirmed names; the same import where nothing changes. */
export function transactionsRespelt(irr: IrrFileImport, names: ConfirmedNames): IrrFileImport {
  if (Object.keys(names).length === 0) return irr;
  const respell = respeller(names), said = new Map<string, string>();
  const nameOf = (n: string): string => { const s = said.get(n) ?? respell(n); said.set(n, s); return s; };
  const side = (ts: Transaction[]): Transaction[] => (ts.every((t) => t.instrumentName === null || nameOf(t.instrumentName) === t.instrumentName) ? ts
    : ts.map((t) => (t.instrumentName === null || nameOf(t.instrumentName) === t.instrumentName ? t : { ...t, instrumentName: nameOf(t.instrumentName) })));
  const fund = side(irr.fund), bench = side(irr.bench);
  return fund === irr.fund && bench === irr.bench ? irr : { ...irr, fund, bench };
}

/** The capital gains report with the confirmed names: its sales join the transactions, and the report before it, by the scheme's name. */
export function gainsRespelt(cg: CgImport, names: ConfirmedNames): CgImport {
  if (Object.keys(names).length === 0) return cg;
  const respell = respeller(names), said = new Map<string, string>();
  const nameOf = (n: string): string => { const s = said.get(n) ?? respell(n); said.set(n, s); return s; };
  return cg.lots.every((l) => nameOf(l.schemeLabel) === l.schemeLabel) ? cg
    : { ...cg, lots: cg.lots.map((l) => (nameOf(l.schemeLabel) === l.schemeLabel ? l : { ...l, schemeLabel: nameOf(l.schemeLabel) })) };
}

/** The names to ask about without those the analyst confirmed: where a later list spells such a fund another way he takes his name back, and is asked. */
export function notConfirmed(near: readonly NearName[], names: ConfirmedNames): readonly NearName[] {
  const said = new Set(Object.values(names).map((c) => nameId(c.name)));
  return near.some((n) => said.has(n.id)) ? near.filter((n) => !said.has(n.id)) : near;
}

/** The holdings with the confirmed names; the same list where nothing changes. */
export function withConfirmedNames(holdings: readonly Holding[], names: ConfirmedNames): readonly Holding[] {
  if (Object.keys(names).length === 0) return holdings;
  let changed = false;
  const out = holdings.map((h) => {
    const id = nameId(h.instrumentName), c = Object.hasOwn(names, id) ? names[id] : undefined;
    if (!c) return h;
    changed = true;
    return { ...h, instrumentName: c.name };
  });
  return changed ? out : holdings;
}
