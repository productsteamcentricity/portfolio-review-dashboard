// Checks for the insight language layer's tests (app/src/insights/language): every number a text states is traced to a
// figure the finding (or page 2's data) carries, through the one formatter; and every phrasing of the bank is rendered on
// a view so the lints run over all text the bank can produce, not only the phrasings a book happens to choose.

import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { bpsNumber, count, inrToCr, money, pct, ratio, share, sharePct } from '../../app/src/insights/language/format.ts';
import { numberTokens } from '../../app/src/insights/language/lint.ts';
import { clausesOf, type ClauseSet, type Phrasing } from '../../app/src/insights/language/clauses.ts';
import { renderSentence } from '../../app/src/insights/language/template.ts';

/** Every number held anywhere in a value (objects, arrays and their lengths). */
export function numbersIn(x: unknown, out: number[] = []): number[] {
  if (typeof x === 'number' && Number.isFinite(x)) out.push(x);
  else if (Array.isArray(x)) { out.push(x.length); for (const e of x) numbersIn(e, out); }
  else if (x && typeof x === 'object') for (const v of Object.values(x)) numbersIn(v, out);
  return out;
}

const digits = (s: string): string => s.replace(/[^\d.]/g, '').replace(/\.$/, '');

/** The digit strings the formatter can print for these figures, every way it formats a number. */
export function printable(figures: readonly number[]): Set<string> {
  const out = new Set<string>();
  for (const x of figures) {
    for (const s of [money(x, 'Cr'), money(x, 'lakh'), money(inrToCr(x), 'Cr'), money(inrToCr(x), 'lakh'), share(x), sharePct(x), pct(x), bpsNumber(x), ratio(x), count(x)]) out.add(digits(s));
    if (Number.isInteger(x) && x >= 0 && x < 10) out.add(String(x));
  }
  return out;
}

/** The numbers of a finding: its figures, rows, guards, coverage and shares, and its children's. */
export const findingNumbers = (f: InsightFinding): number[] => numbersIn([f.figures, f.rows, f.guards.map((g) => g.subjects), f.coverage, f.affectedShare, f.affectedValueCr, (f.children ?? []).map((c) => findingNumbers(c))]);

/** The numbers a text states that no figure explains ([] when every number is traced). */
export function untraced(text: string, names: readonly string[], figures: readonly number[]): string[] {
  const ok = printable(figures);
  return numberTokens(text, names).filter((t) => t !== 'date' && !ok.has(t));
}

/** Every sentence each phrasing of a test's clauses renders on a finding's view (all roles, fitting or not by `fits`). */
export function everyRendering(f: InsightFinding): string[] {
  const set = clausesOf(f.testId) as ClauseSet<Record<string, unknown>> | undefined;
  if (!set) return [];
  const view = { ...set.view(f), cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr };
  const ctx = { items: set.items ?? {}, names: set.names(view) };
  const roles: Array<ReadonlyArray<Phrasing<never>> | undefined> = [set.claim, set.evidence, set.notes, set.implication, set.discussion, set.moderate, set.dataLimited, set.child?.sentences];
  const out: string[] = [];
  for (const ps of roles) for (const p of ps ?? []) for (const s of p.sentences) { const r = renderSentence(s, view, ctx); if (r) out.push(r.text); }
  for (const p of set.child?.item ?? []) for (const s of p.sentences) { const r = renderSentence(`${s}.`, view, ctx); if (r) out.push(r.text); }
  return out;
}
