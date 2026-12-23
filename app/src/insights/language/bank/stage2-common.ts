// What the stage-2 clause sets share (W-208 round 3): the caveats a finding carries in its figures (Stage2Caveat, kept
// there until the guard table covers them), the prose names of a finding's subjects, and the evidence labels: every figure
// a stage-2 finding carries, in plain words, with its base, its source and the date its data is as of. No internal id is
// ever printed: a fund is named by its label, a holding by its name, a test by what it reads. Nothing here computes a
// figure; a value is formatted by format.ts (a percentage difference is converted to basis points, a unit change only).

import type { InsightFinding, Stage2Caveat, Stage2GuardCode } from '../../finding.ts';
import { bps, date, fundName, money, ratio, roundTo, share, sharePct } from '../format.ts';

/** The caveat codes a finding's figures carry, and the subjects of each. */
export function caveatsOf(f: InsightFinding): Map<Stage2GuardCode, string[]> {
  const cs = ((f.figures as { caveats?: Stage2Caveat[] }).caveats ?? []);
  return new Map(cs.map((c) => [c.code, c.subjects]));
}

/** A holding's or a fund's prose name from the finding's own rows; a key the rows do not carry is printed as its short form,
 * a holding id never (it is dropped). */
export function subjectName(f: InsightFinding, key: string): string | null {
  const h = f.rows.holdings.find((r) => r.id === key);
  if (h) return fundName(h.name);
  const r = f.rows.funds.find((x) => x.key === key);
  if (r) return fundName(r.label);
  return /^h_[0-9a-f]{6,}$|#\d+$|^book/.test(key) ? null : fundName(key);
}

/** The names of a list of subjects, internal ids dropped. */
export const namesOf = (f: InsightFinding, keys: readonly string[]): string[] => [...new Set(keys.map((k) => subjectName(f, k)).filter((x): x is string => x !== null))];

/** A list of names for a {list:...:nm} slot. */
export const named = (xs: readonly string[]): Array<{ nm: string }> => xs.map((nm) => ({ nm }));

/** Years with two decimals (a modified duration: 3.05 against 3.00 must not print as 3.0 against 3.0), rounded by
 * format.ts's own rounding. */
export const years2 = (x: number): string => roundTo(x, 2).toFixed(2);

/** A printable text holds no internal id (a test id, a metric path, a holding id, a fund key's line number). */
export const INTERNAL_ID = /\bCIO-[A-Z]|\binsights\.|\bh_[0-9a-f]{6,}\b|#\d+\b|\bstage2\b/;

// ------------------------------------------------------------------------------------------------- evidence labels

export type FigureKind = 'money' | 'inr' | 'share' | 'sharepct' | 'pctToBps' | 'years' | 'count' | 'year' | 'fy' | 'ratio' | 'inrAbs' | 'bps';
/** One figure's printable label: what it is, the base it is on, where it comes from (all in words). */
export type EvidenceLabel = { label: string; base: string; source: string; kind: FigureKind };
/** One printed evidence row. */
export type PrintedEvidence = { label: string; value: string; base: string; source: string; asOf: string };

/** A label for a per-subject metric ("d3.<fund>.readAlpha"): the subject's name is put in front. */
export type SubjectLabel = { suffix: string; label: (name: string) => string; base: string; source: string; kind: FigureKind };

const fmt = (kind: FigureKind, v: number | string): string => {
  if (typeof v === 'string') return v;
  switch (kind) {
    case 'money': return money(v);
    case 'inr': return money(v / 1e7);
    case 'inrAbs': return money(Math.abs(v) / 1e7);
    case 'share': return share(v);
    case 'sharepct': return sharePct(v);
    case 'pctToBps': return bps(v * 100);
    case 'bps': return bps(v);
    case 'years': return `${years2(v)} years`;
    case 'count': return String(v);
    case 'year': return String(v);
    case 'fy': return `${v}-${String((v + 1) % 100).padStart(2, '0')}`;
    case 'ratio': return ratio(v);
  }
};

/** The labels of every stage-2 figure, by test (filled by the bank files). */
export const STAGE2_LABELS: Record<string, { figures: Readonly<Record<string, EvidenceLabel>>; perSubject?: readonly SubjectLabel[]; asOf?: (f: InsightFinding) => string | null }> = {};

/** The printed evidence rows of a stage-2 finding, in the order the finding carries them. A metric without a label is a
 * fault of the bank (a test asserts there is none). */
export function evidenceRowsOf(f: InsightFinding): PrintedEvidence[] {
  const set = STAGE2_LABELS[f.testId];
  if (!set) return [];
  const own = set.asOf?.(f) ?? null;
  const out: PrintedEvidence[] = [];
  const prefix = `insights.${f.testId.replace(/^CIO-/, '').toLowerCase()}.`;
  for (const e of f.evidence) {
    const key = e.metric.startsWith(prefix) ? e.metric.slice(prefix.length) : e.metric;
    const l = set.figures[key];
    const asOf = date(own ?? e.asOf);
    if (l) { out.push({ label: l.label, value: fmt(l.kind, e.value), base: l.base, source: l.source, asOf }); continue; }
    const ps = (set.perSubject ?? []).find((p) => key.endsWith(`.${p.suffix}`));
    if (ps) {
      const subject = key.slice(0, key.length - ps.suffix.length - 1);
      const nm = subjectName(f, subject);
      if (nm) out.push({ label: ps.label(nm), value: fmt(ps.kind, e.value), base: ps.base, source: ps.source, asOf });
    }
  }
  return out;
}

/** The metrics of a finding that have no label (empty when the bank covers them all). */
export function unlabelledMetrics(f: InsightFinding): string[] {
  const set = STAGE2_LABELS[f.testId];
  const prefix = `insights.${f.testId.replace(/^CIO-/, '').toLowerCase()}.`;
  return f.evidence.map((e) => e.metric).filter((m) => {
    const key = m.startsWith(prefix) ? m.slice(prefix.length) : m;
    return !set || (!set.figures[key] && !(set.perSubject ?? []).some((p) => key.endsWith(`.${p.suffix}`)));
  });
}

/** W-208 round 4 (D257 3c): the house rule for a small rupee figure (under Rs 1 lakh), printed after "about": rounded to
 * the thousand from Rs 10,000, to the hundred below it ("about Rs 32,000", never "Rs 31,829"). Larger figures print in lakh
 * or Crore with format.ts's own rounding and are returned as given. Rupees in, rupees out. */
export function houseRupees(rupees: number): number {
  const a = Math.abs(rupees);
  if (a >= 1e5) return rupees;
  const step = a >= 1e4 ? 1000 : a >= 1e3 ? 100 : 10;
  return Math.sign(rupees) * Math.round(a / step) * step;
}
/** The same for a figure in Crore. */
export const houseCr = (cr: number): number => houseRupees(cr * 1e7) / 1e7;
