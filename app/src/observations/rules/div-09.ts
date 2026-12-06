// DIV-09 Sleeve active share and book overlap with the broad index (rule bank docs/new-build/observation-rule-bank.md §6.1; v1+,
// the proxy map, G-4):
//   "Trigger: sleeve active share under `sleeve_active_share_low_pct`, or `sleeve_as_drop_pp` below the lowest single fund's."
//   "E: "Individually the {n} {category} funds are {min_as} to {max_as} different from the {index}; combined, the sleeve is only
//    {sleeve_as} different.""
//   "I: "So {dup_share} of it now duplicates the index." Book clause: "By weight, {book_index_overlap} of the equity book is held
//    exactly as the Nifty 500 holds it.""
//   "RB: reported before and after." (M8: RB falls back to RO here.)
// Driver return, SWOT W (§6.10). Thresholds sleeve_active_share_low_pct (50) and sleeve_as_drop_pp (10), D-030, from the table.
//
// No figure from an earlier review is needed: "below the lowest single fund's" compares the sleeve with its own funds today.
// Figures read, never computed: `index.sleevesByCategoryIndex` (adapter.ts; engine categoryIndexRows): each category sleeve of
// the scope against its category's index (the documented benchmark's: the bank's {index} is a placeholder, so the index varies
// with the sleeve; a default awaiting the owner, the other option being the Nifty 500 for every sleeve), with the sleeve's active
// share and overlap and each of its funds' own active share against the same index. The book clause reads the scope's overlap
// `index.overlap[Nifty 500]` and its uncompared share `index.scopeUnkeyed[Nifty 500]` (both optional: without them the clause is
// dropped, §4 item 1).
//   - "under" is strictly below; "{sleeve_as_drop_pp} below the lowest single fund's" is read as AT LEAST that many points below
//     (default awaiting the owner); both judged on the figures as printed (two decimals), the difference of the two printed
//     figures compared at two decimals, so a card never says 9.99 and fires.
//   - A sleeve is judged only when it pools at least two funds (one fund is DIV-08's), it is not an index-fund sleeve (passive,
//     index-proxy.ts PASSIVE_NOTE), it has a figure, and every one of its funds has its own figure (the sentence names them all;
//     defaults awaiting the owner). When no active sleeve has a figure, the adapter gives the path as missing with the engine's
//     reasons, so the rule is "not evaluated"; a scope with no equity fund likewise.
// TEXT: the bank's E sentence is the diagnosis (it carries the claim; the framework requires a diagnosis) and its I sentence the
// implication, word for word, with the book clause appended to it as an optional clause on the first sleeve only (a sentence of
// eight or more words is never repeated, §5). {category} is the category label with a trailing "Fund" or "Funds" dropped. The
// evidence part (default awaiting the owner) names the sleeve's active share, the index and the proxy fund and its date, and the
// uncompared share. No sentence advises: nothing is withheld; the guard stays in force.
// Defaults awaiting the owner: severity watch; one observation per sleeve; affected share 0.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { coverageClause, isFiniteNum, isObj } from './shared.ts';
import { displayRounded } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';
import { SLEEVES_BY_CATEGORY_INDEX } from '../adapter.ts';
import { isCategoryRows, pctText, printed, proxyNote, unkeyedClause } from './div-08.ts';

export const BOOK_INDEX = 'Nifty 500';
const isBookUnkeyed = (v: unknown): v is { book: number; proxy: number } =>
  isObj(v) && isFiniteNum(v.book) && v.book >= 0 && v.book <= 1 && isFiniteNum(v.proxy) && v.proxy >= 0 && v.proxy <= 1;
const isPct0to100 = (v: unknown): v is number => isFiniteNum(v) && v >= 0 && v <= 100;

/** The category for the sentence: "Value / Contra Fund" -> "Value / Contra" (default awaiting the owner). */
export const categoryWords = (label: string): string => label.trim().replace(/\s+funds?$/i, '');

export const DIV_09_BANK_E = 'Individually the {n} {category} funds are {min_as} to {max_as} different from the {index}; combined, the sleeve is only {sleeve_as} different.';
export const DIV_09_BANK_I = 'So {dup_share} of it now duplicates the index.';
export const DIV_09_BANK_BOOK = 'By weight, {book_index_overlap} of the equity book is held exactly as the Nifty 500 holds it.';

export const DIV_09 = defineRule({
  id: 'DIV-09',
  version: 1,
  family: 'construction',
  modes: ['RO', 'RB'],
  section: 'construction',
  driver: 'return',
  swot: ['W'],
  inputs: {
    sleeves: { path: SLEEVES_BY_CATEGORY_INDEX, is: isCategoryRows },
    book: { path: `index.overlap[${BOOK_INDEX}]`, is: isPct0to100, optional: true },
    bookUnkeyed: { path: `index.scopeUnkeyed[${BOOK_INDEX}]`, is: isBookUnkeyed, optional: true },
  },
  thresholds: ['sleeve_active_share_low_pct', 'sleeve_as_drop_pp', 'coverage_qualify'],
  templates: {
    RO: {
      diagnosis: DIV_09_BANK_E,
      // default awaiting the owner: the bank words no evidence part
      evidence: 'The {category} sleeve: active share {sleeve_as} against the {index} ({proxy_note}){unkeyed_clause}{coverage_clause}.',
      implication: `${DIV_09_BANK_I}{book_clause}`,
    },
  },
  evaluate(ctx) {
    const { sleeve_active_share_low_pct: low, sleeve_as_drop_pp: drop, coverage_qualify: qualify } = ctx.t;
    const { book, bookUnkeyed } = ctx.values;
    const findings: Finding[] = [];
    for (const s of ctx.values.sleeves) {
      if (s.kind !== 'sleeve' || s.passive || s.funds < 2 || s.index === null || s.activeShare === undefined || s.overlap === undefined) continue;
      const members = s.members ?? [];
      if (s.membersWhy !== undefined || members.length !== s.funds || members.some((m) => m.activeShare === undefined)) continue;
      const sleeveAs = printed(s.activeShare);
      const fundAs = members.map((m) => printed(m.activeShare!));
      const minAs = Math.min(...fundAs);
      const maxAs = Math.max(...fundAs);
      const under = sleeveAs < low; // the bank: "under"
      const dropped = displayRounded(minAs - sleeveAs, DEFAULT_DECIMALS) >= drop; // "drop_pp below the lowest single fund's"
      if (!under && !dropped) continue;
      const first = findings.length === 0;
      const bookClause = first && book !== undefined
        // the bank's sentence; the uncompared share (default wording awaiting the owner) inside it, before its full stop
        ? ` ${DIV_09_BANK_BOOK.replace('{book_index_overlap}', pctText(book)).replace(/\.$/, '')}${bookUnkeyed !== undefined && printed(bookUnkeyed.book * 100) > 0 ? ` (${pctText(bookUnkeyed.book * 100)} of the equity book could not be compared)` : ''}.`
        : '';
      const evidence = [
        ctx.evidence('sleeves', { metric: `${SLEEVES_BY_CATEGORY_INDEX}[${s.key}].activeShare`, value: s.activeShare, unit: 'pct' }),
        ...members.map((m) => ctx.evidence('sleeves', { metric: `${SLEEVES_BY_CATEGORY_INDEX}[${s.key}].members[${m.key}].activeShare`, value: m.activeShare!, unit: 'pct' })),
        ctx.evidence('sleeves', { metric: `${SLEEVES_BY_CATEGORY_INDEX}[${s.key}].proxy`, value: `${s.index}: ${proxyNote(s)}`, unit: 'label' }),
      ];
      if (bookClause !== '') evidence.push(ctx.evidence('book', { metric: `index.overlap[${BOOK_INDEX}]` }));
      findings.push({
        severity: 'watch',
        subject: s.key,
        affectedShare: 0,
        evidence,
        fills: {
          n: String(s.funds),
          category: categoryWords(s.label),
          min_as: pctText(minAs),
          max_as: pctText(maxAs),
          index: s.index,
          sleeve_as: pctText(s.activeShare),
          dup_share: pctText(s.overlap),
          proxy_note: proxyNote(s),
          unkeyed_clause: unkeyedClause(s.unkeyedShare, 'the sleeve\'s'),
          coverage_clause: coverageClause(s.coverage, qualify, 'the compared equity'),
          book_clause: bookClause,
        },
      });
    }
    return findings;
  },
});
