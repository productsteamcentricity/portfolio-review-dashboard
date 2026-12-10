// Composition of one observation run (module M5a; docs/new-build/observation-rule-bank.md §1.1, §4 items 1, 4 to 6, 8,
// 10, §5): from the rules' results to what a screen, the workbook's Observations sheet and the narrative and SWOT
// slides print, in the documents' order. Pure: no store, no screen, no Date; the same output in every time zone.
//
//   - Text (§4 item 1, "a sentence is emitted only if every placeholder is filled"): the rule's part templates for the
//     run's mode (RB falls back to RO), each placeholder filled from the finding's fills. A part with a placeholder left
//     unfilled is LEFT OUT, as a part that fills to nothing is (W-53c); only when no part is left is the observation not
//     shown ("gate failed", naming the part and the fill, never a raw placeholder). Every text and pointer is linted
//     (lint.ts); a failing text is reported, never altered.
//   - Materiality (§4 item 4) = affectedShare x severity weight x 100, rounded to MATERIALITY_DECIMALS (9) places so
//     that floating-point noise never decides a tie (0.7 x 0.8 and 0.56 x 1.0 are both 56); ties then go by section.
//   - Suppression (§4 item 6): an observation of a rule named in a fired rule's `suppresses` is suppressed with a reason.
//   - Order (§4 items 4 and 8): materiality, highest first, then section order; synthesis always last. The documents
//     give no further tie-break: registry order, then the rule's own finding order, keep the output stable.
//   - Narrative (§1.1, §4 item 5): the first per_slide_max (8) shown observations of drivers risk, return and both go to
//     the slide, grouped under the driver in that order, materiality order within each; the rest go to the screen and the
//     sheet only. Driver "none" (qualifiers) is not in the narrative.
//   - SWOT (§4 item 10): each shown observation feeds each quadrant of its swot list with its pointer; each quadrant
//     takes up to four, by materiality; an empty quadrant is marked empty (its line and footnote are the slide's).
//   - No advice (review V-50 M1, W-53b): a part template that fails the project's no-advice guard (ADVICE_WORDS) is
//     withheld, and that PART alone: it is left out of the text (the full text, the edit's prefill, any export) and listed
//     in `withheldParts`; the screen prints the fixed line WORDING_AWAITING_OWNER in its place on the card only (W-53c).
//     The passing parts print as written. With no passing part the observation is not shown, its reason
//     WORDING_AWAITING_OWNER. A rule may name further parts to withhold the same way in its finding's WITHHELD_FILL (W-71).
//     One part passes by the owner's rulings (W-82, W-93, W-101, APPROVED_ADVICE_EXCEPTIONS): PERF-06's diagnosis, his
//     sentences as one template.
//   - What did not print is kept (review V-11 F2): the run's refused findings (`problems`) and every rule that ended in
//     error, silent or not evaluated (`notFired`), so a screen built on the Composition alone cannot lose them.

import type {
  Observation, ObservationDriver, ObservationMode, ObservationRun, ObservationSeverity, RuleResult, SwotQuadrant,
} from '../model/observation.ts';
import type { AnyRule, PartTemplates, RuleRegistry } from './framework.ts';
import { fillTemplate, SECTIONS } from './framework.ts';
import { lintObservationText, lintPointer, lintRepeats } from './lint.ts';
import type { ObservationLintFinding } from './lint.ts';
import { OBSERVATION_THRESHOLDS } from './thresholds.ts';
import type { ThresholdTable } from './thresholds.ts';

/** §4 item 4: the severity weights of materiality. */
export const SEVERITY_WEIGHT: Readonly<Record<ObservationSeverity, number>> = Object.freeze({
  action: 1.0, attention: 0.8, watch: 0.5, positive: 0.4,
});
/** §4 item 10: pointers per SWOT quadrant. */
export const SWOT_QUADRANT_MAX = 4;
/** §1.1: the narrative's groups, in order. */
export const NARRATIVE_DRIVERS: readonly ObservationDriver[] = ['risk', 'return', 'both'];
const QUADRANTS: readonly SwotQuadrant[] = ['S', 'W', 'O', 'T'];

/** The project's no-advice guard on a text part: no should, consider, recommend, buy, sell or switch (the same words as
 * the rules' template test). Read on the template, never on a fill (a fund's name is not advice). No closing word
 * boundary on purpose (W-53c, review F2): with one, "switches", "switching", "switched", "sells", "selling", "buys",
 * "buying", "recommends", "recommended", "considering" would pass; without it the guard fails safe ("considerable" is
 * also withheld). */
export const ADVICE_WORDS = /\b(?:should|consider|recommend|buy|sell|switch)/i;
/** A template the owner approved although it fails ADVICE_WORDS: it prints only for this rule, this part and this exact
 * template text. */
export type ApprovedAdviceException = { readonly ruleId: string; readonly part: TextPart; readonly template: string; readonly ruling: string };
/** The approved exceptions to the no-advice guard, matched by identity (rule id, part and the template text, exactly).
 * One entry: PERF-06's diagnosis (perf-06.ts PERF_06_SWITCH_TEXT), by the owner's ruling of 7 Dec 2026 ("Warrant a switch
 * review" prints as an approved exception to the no-advice check) and his rulings of 8, 9 and 10 Dec 2026 (W-93, W-101):
 * his sentences "Singular for one fund (Recommended)", "Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a
 * switch review rather than continued monitoring.", "Name all three (Recommended)", "Alpha Fund lags on all three
 * readings, 1Y, 3Y and 5Y, so ...", and "Switch review" for a fund behind on 1Y and 5Y, as ONE template whose
 * {lag_readings} fill is only ever a value of the frozen record perf-06.ts PERF_06_SWITCH_READINGS and whose grammar fills
 * (lags/lag, it/they, warrants/warrant) give the plural for two or more funds (the plural is a default, not his words),
 * printed for funds lagging on any two or all three of 1Y, 3Y and 5Y. Any other rule, part or text, one word changed
 * included, is still withheld; WITHHELD_FILL still withholds. */
export const APPROVED_ADVICE_EXCEPTIONS: readonly ApprovedAdviceException[] = Object.freeze([
  Object.freeze({
    ruleId: 'PERF-06',
    part: 'diagnosis' as const,
    template: '{fund_list} {lag_verb} on {lag_readings}, so {pronoun} {warrant_verb} a switch review rather than continued monitoring.',
    ruling: 'owner\'s rulings of 8, 9 and 10 Dec 2026 ("Singular for one fund (Recommended)"; "Name all three (Recommended)"; "Switch review" for a fund behind on 1Y and 5Y)',
  }),
]);
const approvedException = (ruleId: string | undefined, part: TextPart, template: string): boolean =>
  APPROVED_ADVICE_EXCEPTIONS.some((x) => x.ruleId === ruleId && x.part === part && x.template === template);
/** The no-advice guard on one part's template: it fails on ADVICE_WORDS unless an approved exception matches exactly. */
const failsAdviceGuard = (ruleId: string | undefined, part: TextPart, template: string): boolean =>
  ADVICE_WORDS.test(template) && !approvedException(ruleId, part, template);
/** Default awaiting the owner (W-53b ticket wording): the line printed in place of a part withheld by the guard, and the
 * reason of an observation none of whose parts passes it. */
export const WORDING_AWAITING_OWNER = 'wording awaiting the owner';
export type TextPart = 'evidence' | 'diagnosis' | 'implication' | 'action';
/** W-71: a finding's fill (read by no template) naming parts, comma-separated, that the composer withholds EXACTLY as a part
 * failing the no-advice guard (left out of the text, listed in `withheldParts`, WORDING_AWAITING_OWNER on the card only): for
 * the bank's words that advise without a guard word (DIV-03's "Consolidating the pair...") or that are untrue for one finding
 * (DIV-03's "Two active fees" on a pair with a passive fund). It only adds to the guard, never lifts it. */
export const WITHHELD_FILL = 'withheld_parts';
const forcedWithheld = (fills: Readonly<Record<string, string>>): ReadonlySet<string> =>
  new Set((fills[WITHHELD_FILL] ?? '').split(',').map((s) => s.trim()).filter((s) => s !== ''));

/** The precision materiality is compared and kept at: the documents give none; 9 places only remove float noise. */
export const MATERIALITY_DECIMALS = 9;
const MATERIALITY_SCALE = 10 ** MATERIALITY_DECIMALS;

export const materialityOf = (o: Pick<Observation, 'affectedShare' | 'severity'>): number =>
  Math.round(o.affectedShare * SEVERITY_WEIGHT[o.severity] * 100 * MATERIALITY_SCALE) / MATERIALITY_SCALE;

/** A rule's result that printed nothing for a reason the screen must show. */
export type NotFired = Extract<RuleResult, { kind: 'error' | 'silent' | 'not-evaluated' }>;

export type ComposedText = { parts: { evidence: string; diagnosis: string; implication: string; action?: string }; full: string };

export type ComposedObservation = {
  observation: Observation;
  materiality: number;
  /** The text in the run's mode; null when withheld or when the rule has no templates. */
  text: ComposedText | null;
  pointers: Partial<Record<SwotQuadrant, string>>;
  /** Lint findings on this observation's text and pointers (the text is left as it is). */
  lint: readonly ObservationLintFinding[];
  /** Why it is not printed: suppressed by another rule, a gate failed (an unfilled core placeholder), or no part passes
   * the no-advice guard (WORDING_AWAITING_OWNER). */
  suppressedReason?: string;
  /** The parts withheld by the no-advice guard: left out of `text` (empty there); the screen's card prints
   * WORDING_AWAITING_OWNER in their place. Absent when none. */
  withheldParts?: readonly TextPart[];
};

export type NarrativeGroup = { driver: ObservationDriver; items: readonly ComposedObservation[] };

export type Composition = {
  scopeKey: ObservationRun['scopeKey'];
  mode: ObservationMode;
  asOf: string;
  /** Every printable observation, in print order: what the screen and the Observations sheet show. */
  shown: readonly ComposedObservation[];
  /** Observations not printed, each with its reason, in the same order. */
  suppressed: readonly ComposedObservation[];
  narrative: {
    slide: readonly NarrativeGroup[];
    /** Narrative observations beyond the slide's cap: screen and sheet only. */
    overflow: readonly ComposedObservation[];
    slideMax: number;
    slideMin: number;
    /** Fewer than per_slide_min observations for the slide; the documents give no rule for it (reported only). */
    belowSlideMin: boolean;
  };
  swot: Readonly<Record<SwotQuadrant, { pointers: readonly { observationId: string; text: string }[]; empty: boolean }>>;
  /** Driver "none": qualifiers, shown on the screen and sheet, not in the narrative. */
  qualifiers: readonly ComposedObservation[];
  /** Every lint finding of the composition, including sentences repeated across it. */
  lint: readonly ObservationLintFinding[];
  /** Findings the run refused as malformed or repeated, by rule, in run order (RuleResult problems). */
  problems: readonly { ruleId: string; problem: string }[];
  /** The rules that ended in error, silent or not evaluated, in run order, each with its reason. */
  notFired: readonly NotFired[];
};

/** Fills a template (kept in framework.ts, which refuses an empty text with it; re-exported for the rules). */
export { fillTemplate };

function composeText(rule: AnyRule | undefined, o: Observation, mode: ObservationMode): { text: ComposedText | null; withheld?: string; withheldParts: TextPart[] } {
  const tpl: PartTemplates | undefined = rule?.templates ? (mode === 'RB' ? rule.templates.RB ?? rule.templates.RO : rule.templates.RO) : undefined;
  const withheldParts: TextPart[] = [];
  if (tpl === undefined) return { text: null, withheldParts };
  const fills = o.fills ?? {};
  const forced = forcedWithheld(fills);
  const parts: ComposedText['parts'] = { evidence: '', diagnosis: '', implication: '' };
  const unfilled: string[] = [];
  let passing = 0;
  // Each part on its own: a part needing a fill that does not exist is left out; a part failing the no-advice guard is
  // withheld (left out of the text, listed); the others print.
  for (const f of ['diagnosis', 'evidence', 'implication'] as const) {
    const r = fillTemplate(tpl[f], fills);
    if ('unfilled' in r) { unfilled.push(`the ${f} part needs the fill ${r.unfilled}, which is not available`); continue; }
    if (failsAdviceGuard(rule?.id, f, tpl[f]) || forced.has(f)) { withheldParts.push(f); continue; }
    parts[f] = r.text;
    if (r.text.trim() !== '') passing += 1;
  }
  if (tpl.action !== undefined) {
    const r = fillTemplate(tpl.action, fills);
    if ('text' in r && r.text.trim() !== '') {
      if (failsAdviceGuard(rule?.id, 'action', tpl.action) || forced.has('action')) withheldParts.push('action');
      else { parts.action = r.text; passing += 1; }
    }
  }
  if (passing === 0 && unfilled.length > 0) return { text: null, withheld: `gate failed: ${unfilled.join('; ')}`, withheldParts };
  if (passing === 0 && withheldParts.length > 0) return { text: null, withheld: WORDING_AWAITING_OWNER, withheldParts };
  const full = [parts.diagnosis, parts.evidence, parts.implication, parts.action ?? '']
    .map((s) => s.trim()).filter((s) => s !== '').join(' ');
  return { text: { parts, full }, withheldParts };
}

function composePointers(rule: AnyRule | undefined, o: Observation): Partial<Record<SwotQuadrant, string>> {
  const out: Partial<Record<SwotQuadrant, string>> = {};
  for (const q of o.swot) {
    const tpl = rule?.pointerTemplates?.[q];
    if (tpl === undefined) continue;
    const r = fillTemplate(tpl, o.fills ?? {});
    if ('text' in r) out[q] = r.text;
  }
  return out;
}

/** Composes one run. `rules` gives the templates and `suppresses` of the rules that ran (the run's registry). */
export function composeRun(
  run: ObservationRun,
  rules: RuleRegistry | readonly AnyRule[],
  table: ThresholdTable = OBSERVATION_THRESHOLDS,
): Composition {
  const list = Array.isArray(rules) ? (rules as readonly AnyRule[]) : (rules as RuleRegistry).list();
  const byId = new Map<string, AnyRule>(list.map((r) => [r.id, r]));

  // Every fired observation, with its registry position and finding position for the stable tie-break.
  type Row = { c: ComposedObservation; reg: number; idx: number };
  const rows: Row[] = [];
  const firedRules: string[] = [];
  for (const [reg, res] of run.results.entries()) {
    if (res.kind !== 'fired') continue;
    firedRules.push(res.ruleId);
    for (const [idx, o] of res.observations.entries()) {
      const rule = byId.get(o.ruleId);
      const { text, withheld, withheldParts } = composeText(rule, o, run.mode);
      const pointers = composePointers(rule, o);
      const lint = [
        ...(text ? lintObservationText(text.full) : []),
        ...Object.values(pointers).flatMap((p) => lintPointer(p)),
      ];
      const c: ComposedObservation = { observation: o, materiality: materialityOf(o), text, pointers, lint, ...(withheldParts.length > 0 ? { withheldParts } : {}) };
      if (withheld !== undefined) c.suppressedReason = withheld;
      rows.push({ c, reg, idx });
    }
  }

  // §4 item 6: suppression by any fired rule (the documents do not say a suppressed rule stops suppressing).
  const suppressors = new Map<string, string[]>();
  for (const id of firedRules) {
    for (const s of byId.get(id)?.suppresses ?? []) suppressors.set(s, [...(suppressors.get(s) ?? []), id]);
  }
  for (const { c } of rows) {
    const by = suppressors.get(c.observation.ruleId);
    if (by !== undefined && c.suppressedReason === undefined) c.suppressedReason = `suppressed by ${by.join(', ')} (one rule, one sentence family)`;
  }

  const sectionRank = (o: Observation): number => (o.section === 'synthesis' ? SECTIONS.length : SECTIONS.indexOf(o.section));
  rows.sort((a, b) => {
    const sa = a.c.observation.section === 'synthesis' ? 1 : 0;
    const sb = b.c.observation.section === 'synthesis' ? 1 : 0;
    return sa - sb
      || b.c.materiality - a.c.materiality
      || sectionRank(a.c.observation) - sectionRank(b.c.observation)
      || a.reg - b.reg
      || a.idx - b.idx;
  });
  const ordered = rows.map((r) => r.c);
  const shown = ordered.filter((c) => c.suppressedReason === undefined);
  const suppressed = ordered.filter((c) => c.suppressedReason !== undefined);

  const slideMax = table.values.per_slide_max;
  const slideMin = table.values.per_slide_min;
  const narrativeAll = shown.filter((c) => NARRATIVE_DRIVERS.includes(c.observation.driver));
  const onSlide = narrativeAll.slice(0, slideMax);
  const slide = NARRATIVE_DRIVERS
    .map((driver) => ({ driver, items: onSlide.filter((c) => c.observation.driver === driver) }))
    .filter((g) => g.items.length > 0);

  const swot = Object.fromEntries(QUADRANTS.map((q) => {
    const pointers = shown
      .filter((c) => c.observation.swot.includes(q) && c.pointers[q] !== undefined)
      .slice(0, SWOT_QUADRANT_MAX)
      .map((c) => ({ observationId: c.observation.id, text: c.pointers[q]! }));
    return [q, { pointers, empty: pointers.length === 0 }];
  })) as unknown as Composition['swot'];

  const deckTexts = [
    ...shown.flatMap((c) => (c.text ? [c.text.full] : [])),
    ...QUADRANTS.flatMap((q) => swot[q].pointers.map((p) => p.text)),
  ];
  const lint = [...shown.flatMap((c) => c.lint), ...lintRepeats(deckTexts)];

  return {
    scopeKey: run.scopeKey, mode: run.mode, asOf: run.asOf,
    shown, suppressed,
    narrative: { slide, overflow: narrativeAll.slice(slideMax), slideMax, slideMin, belowSlideMin: onSlide.length < slideMin },
    swot,
    qualifiers: shown.filter((c) => c.observation.driver === 'none'),
    lint,
    problems: run.results.flatMap((r) => (r.kind === 'fired' ? (r.problems ?? []).map((problem) => ({ ruleId: r.ruleId, problem })) : [])),
    notFired: run.results.filter((r): r is NotFired => r.kind === 'error' || r.kind === 'silent' || r.kind === 'not-evaluated'),
  };
}
