// C-07 review-snapshot, Review Only variant (deck-design-system.md §4 row C-07, §3 "Verdict banner"; architecture §11; rule
// bank §4 item 9; deck A slide 4 geometry; plan piece A35, M5): exactly one a deck, Review Only mode only (the With
// Rebalancing variant is not built; deck-picker-vm.ts says so). From the top:
//   - the verdict banner: no verdict is written in this build (the synthesis rule SYN-01 is not built), and the banner says
//     so (default awaiting the owner); never a sentence of this module's own about the portfolio;
//   - the facts strip (architecture §11, F1 to F11), two rows of tiles: each fact a view-model figure as the screen prints it
//     (its display, marker and notes), else the dash with its reason on the slide ("not computed in this build");
//   - "What is working": up to 4 cards, observations/snapshot.ts reviewOnlySnapshotSlots `working`;
//   - "What needs attention": up to 6 rows that always cover the three families (concentration, overlap, fund quality): the
//     slots' `attention` in the composition's order, and for each family not among them a row of its own: its first fired
//     observation shown, else its status (no rule of it fired, or not evaluated; the neutral fact line of the rule bank is
//     not built, owner wording); a row that does not fit the slide is left off and counted on the slide, never a family's row.
// A card's text follows C-13's rule (deckTextOf: a stale or lint-failing edit is set aside with a note on the slide).
// Every figure is the view-model's; the only arithmetic is the layout.

import type { Figure, OverviewVM } from '../../../views/overview-vm.ts';
import type { CellDisplay } from '../../../views/format.ts';
import type { EquityVM } from '../../../views/lookthrough-vm.ts';
import type { ObservationCard, ObservationsVM } from '../../../views/observations-vm.ts';
import type { Composition } from '../../../observations/compose.ts';
import { reviewOnlySnapshotSlots, SNAPSHOT_ATTENTION_MAX, SNAPSHOT_FAMILIES, type SnapshotFamily } from '../../../observations/snapshot.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { insightBox, KPI, kpiTile, sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, displayText, noteBoxHeight, statusSentences, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeNotes, sentence } from './C-15-analytics-equity.ts';
import { deckTextOf, hasWithheld, leftOutSentence, observationLead, withheldSentence } from './C-13-observations-narrative.ts';

export const C07_ID = 'C-07';
/** The slide title (the deck plan's "Review snapshot"): a default awaiting the owner. */
export const C07_TITLE = 'Review Snapshot';
/** Deck A slide 4's banner label. */
export const C07_BANNER_LABEL = 'OUR VIEW';
/** Default awaiting the owner: the banner while no verdict is written (SYN-01 is not built). */
export const C07_NO_VERDICT = 'No verdict is written in this build: the synthesis rule (SYN-01) is not built (default awaiting the owner).';
export const C07_WORKING = 'What is working';
export const C07_ATTENTION = 'What needs attention';
/** Default awaiting the owner: the "What is working" area with no positive observation to print. */
export const C07_NO_WORKING = 'No positive observation with a text to print on the data supplied.';
export const C07_NOT_COMPUTED = 'not computed in this build';
export const FAMILY_TITLE: Readonly<Record<SnapshotFamily, string>> = { concentration: 'Concentration', overlap: 'Overlap', 'fund-quality': 'Fund quality' };
/** Default awaiting the owner: the status row of a family with no fired rule (the rule bank's neutral fact line is not built). */
export const NEUTRAL_NOT_BUILT = 'its neutral fact line is not built yet (default awaiting the owner)';

export const C07_LAYOUT = {
  banner: { x: 13, y: 76, w: 934, h: 36 },
  tiles: { y: 118, rowGap: 2.5, colGap: 2, perRow: 6 },
  labelsY: 222,
  working: { x: 13, w: 300 },
  attention: { x: 323, w: 624 },
  lineHeight: 9.6,
  pad: 4,
  gap: 4,
} as const;

/** One fact of the strip: a view-model figure, or null with the reason of its dash. */
export type C07Fact = { id: string; label: string; figure: Figure | null; why: string | null };
export type C07Facts = { facts: C07Fact[]; notes: string[] };

/**
 * The facts strip (architecture §11) from the view-models the screen has: F1 to F3 the overview's KPIs (the family's: a
 * client or an adviser gets the dash with that reason); F6 the scope's equity look-through, the top three sectors together;
 * every other fact the dash, not computed in this build. `notes`: the sentences the printed figures need.
 */
export function c07Facts(overview: OverviewVM, equity: EquityVM | null, family: boolean): C07Facts {
  const kpi = (id: string): Figure | null => overview.kpis.find((k) => k.id === id)?.figure ?? null;
  const kpiLabel = (id: string, fallback: string): string => overview.kpis.find((k) => k.id === id)?.label ?? fallback;
  const notFamily = 'the overview figures are the family\'s; for a client or an adviser they are not computed in this build';
  const fromOverview = (id: string, fid: string, fallback: string): C07Fact => {
    const f = family ? kpi(id) : null;
    return { id: fid, label: kpiLabel(id, fallback), figure: f, why: f ? null : family ? C07_NOT_COMPUTED : notFamily };
  };
  const dash = (id: string, label: string): C07Fact => ({ id, label, figure: null, why: C07_NOT_COMPUTED });
  const eq = equity && equity.exposure.value.kind === 'value' && equity.exposure.value.v > 0 ? xmlSafeCopy(equity) : null;
  const facts: C07Fact[] = [
    fromOverview('cmv', 'F1', 'Current value'), fromOverview('invested', 'F2', 'Invested value'), fromOverview('gain', 'F3', 'Unrealised gain/loss'),
    dash('F4', 'Asset allocation'), dash('F5', 'Market-cap exposure'),
    eq ? { id: 'F6', label: 'Sector exposure', figure: eq.topThreeSectors, why: null } : { id: 'F6', label: 'Sector exposure', figure: null, why: 'this scope has no equity looked through' },
    dash('F7', 'Performance against benchmark'), dash('F8', 'Risk-adjusted metrics'), dash('F9', 'Concentration'), dash('F10', 'Overlap'), dash('F11', 'Fund quality'),
  ];
  const notes: string[] = [];
  const ov = new Set(facts.slice(0, 3).flatMap((f) => f.figure?.notes ?? []));
  notes.push(...overview.notes.filter((n) => ov.has(n.id)).map((n) => n.text));
  if (eq) {
    notes.push(`Sector exposure: ${eq.topThreeLabel}, ${eq.mix.shareOf}.`, sentence(eq.asOn), sentence(`Coverage: ${eq.coverage.text}`));
    const ids = new Set(eq.topThreeSectors.notes);
    notes.push(...eq.notes.filter((n) => ids.has(n.id)).map((n) => n.text));
    if (eq.sectorsNotRanked) notes.push(eq.sectorsNotRanked);
  }
  return { facts, notes };
}

const DASH: CellDisplay = { text: MISSING_MARKER, marker: null, footnoteStatus: null, negative: false };

type Row = { kind: 'card'; card: ObservationCard; text: string | null; edited: boolean; family: SnapshotFamily | null } | { kind: 'status'; text: string; family: SnapshotFamily };

export type C07Input = { vm: ObservationsVM; composition: Composition; facts: C07Facts };
export type C07Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null };
export type C07Result = {
  pages: 1;
  working: string[];
  /** The attention rows printed: a card's key, or "status:<family>". */
  attention: string[];
  /** Families each covered by a printed row. */
  covered: SnapshotFamily[];
  facts: { id: string; text: string }[];
  footnotes: string[];
  boxes: string[][];
  overflowNotes: string[];
  charts: [];
};

export function renderC07(pptx: PptxPresentation, input: C07Input, opts: C07Options): C07Result {
  if (input.composition.mode !== 'RO') throw new Error('C-07: the With Rebalancing variant is not built');
  const { measure } = opts;
  const vm = xmlSafeCopy(input.vm);
  const L = C07_LAYOUT;
  const slots = reviewOnlySnapshotSlots(input.composition);
  const cards = new Map([...vm.groups.flatMap((g) => g.items), ...vm.qualifiers].map((c) => [c.id, c]));
  const leftOut: { ruleId: string; reason: string }[] = [];
  const leftKeys = new Set<string>();
  const asides: string[] = [];
  const withheld: string[] = [];
  const textOf = (c: ObservationCard): { text: string; edited: boolean } | null => {
    const t = deckTextOf(c);
    if ('leftOut' in t) { leftOut.push({ ruleId: c.ruleId, reason: t.leftOut }); leftKeys.add(c.key); return null; }
    if (t.setAside) asides.push(t.setAside);
    if (!t.edited && hasWithheld(c)) withheld.push(c.ruleId);
    return { text: t.text, edited: t.edited };
  };
  const familyOf = (ruleId: string): SnapshotFamily | null => (Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).find((f) => SNAPSHOT_FAMILIES[f].includes(ruleId)) ?? null;

  // What is working: the slots' positives (at most 4), each with a text.
  const working = slots.working.map((x) => cards.get(x.observation.id)).filter((c): c is ObservationCard => !!c)
    .map((c) => ({ card: c, t: textOf(c) })).flatMap((x) => (x.t ? [{ card: x.card, text: x.t.text }] : []));

  // What needs attention: a row per family not covered by the slots' rows, then the slots' rows up to six in all.
  const attention: Row[] = slots.attention.map((x) => cards.get(x.observation.id)).filter((c): c is ObservationCard => !!c)
    .map((c) => ({ kind: 'card' as const, card: c, text: null, edited: false, family: familyOf(c.ruleId) }));
  // A family is covered by a printed row of it; a family not covered gets a row of its own: its first fired observation
  // shown, else its status. Rows of the slots that would push a family's own row past six give way (each family kept).
  const statusOf = (fam: SnapshotFamily, firedIds: readonly string[], left: ObservationCard | null): Row => {
    const ids = SNAPSHOT_FAMILIES[fam];
    const title = FAMILY_TITLE[fam];
    if (left) return { kind: 'status', family: fam, text: `${title}: ${left.ruleId} fired; its text is left out (${leftOut.find((l) => l.ruleId === left.ruleId)?.reason ?? 'no text'}).` };
    const hidden = input.composition.suppressed.filter((x) => firedIds.includes(x.observation.id));
    if (hidden.length > 0) {
      return { kind: 'status', family: fam, text: `${title}: ${[...new Set(hidden.map((x) => x.observation.ruleId))].join(', ')} fired and ${hidden.length === 1 ? 'is' : 'are'} not shown (${xmlSafe(hidden[0]!.suppressedReason ?? '')}).` };
    }
    const notEval = vm.notFired.filter((r) => ids.includes(r.ruleId) && r.outcome !== 'silent').map((r) => r.ruleId);
    const notTested = vm.notTested.filter((r) => ids.includes(r.ruleId)).map((r) => r.ruleId);
    return { kind: 'status', family: fam, text: `${title}: no rule of this family fired on the data supplied; ${NEUTRAL_NOT_BUILT}.${notEval.length ? ` Not evaluated: ${notEval.join(', ')}.` : ''}${notTested.length ? ` Not tested on this scope: ${notTested.join(', ')}.` : ''}` };
  };
  const withText = (r: Row): Row => {
    if (r.kind !== 'card') return r;
    const t = textOf(r.card);
    return { ...r, text: t?.text ?? null, edited: t?.edited ?? false };
  };
  const familyRows: Row[] = [];
  let kept: Row[] = [];
  for (;;) {
    kept = attention.slice(0, Math.max(0, SNAPSHOT_ATTENTION_MAX - familyRows.length));
    const missing = slots.families.filter((f) => !kept.some((r) => r.family === f.family) && !familyRows.some((r) => r.family === f.family));
    if (missing.length === 0) break;
    for (const f of missing) {
      const first = f.firedIds.map((id) => cards.get(id)).find((c): c is ObservationCard => !!c);
      familyRows.push(first ? { kind: 'card', card: first, text: null, edited: false, family: f.family } : statusOf(f.family, f.firedIds, null));
    }
  }
  const rows: Row[] = [...kept, ...familyRows].map(withText);
  // A family whose only row has no text that can be printed keeps a status row saying so.
  const printable = rows.flatMap((r): Row[] => {
    if (r.kind === 'status' || r.text !== null) return [r];
    const fam = r.family;
    if (fam === null || rows.some((x) => x !== r && x.family === fam && (x.kind === 'status' || x.text !== null))) return [];
    return [statusOf(fam, [], r.card)];
  });
  // Every observation needing attention (with a text) that no printed row carries is counted on the slide.
  const attentionKeys = input.composition.shown
    .filter((x) => x.text !== null && (x.observation.severity === 'attention' || x.observation.severity === 'action'))
    .map((x) => cards.get(x.observation.id)?.key).filter((k): k is string => !!k && !leftKeys.has(k));
  const extraOf = (rs: readonly Row[]): number => attentionKeys.filter((k) => !rs.some((r) => r.kind === 'card' && r.card.key === k)).length;

  // The notes that stay on the slide.
  const f = input.facts;
  const dashes = new Map<string, string[]>();
  for (const x of f.facts) if (!x.figure) dashes.set(x.why ?? C07_NOT_COMPUTED, [...(dashes.get(x.why ?? C07_NOT_COMPUTED) ?? []), x.label]);
  const dashNotes = [...dashes].map(([why, labels]) => `A dash marks a fact ${why === C07_NOT_COMPUTED ? C07_NOT_COMPUTED : `left blank: ${why}`}: ${labels.join(', ')}.`);
  const figs = f.facts.flatMap((x) => (x.figure ? [x.figure.display] : []));
  const notOnSlide = (n: number) => `${n} further ${n === 1 ? 'observation needing attention is' : 'observations needing attention are'} not on this slide (six rows at most, each family kept).`;

  const protectedOf = (extra: number): string[] => [
    ...observationLead(opts.scopeLabel, opts.asOnText),
    ...dashNotes, ...statusSentences(figs), ...f.notes.map((s) => xmlSafe(s)),
    ...asides, ...((): string[] => { const w = withheldSentence([...new Set(withheld)]); return w ? [w] : []; })(),
    ...((): string[] => { const s = leftOutSentence(leftOut, 'this slide'); return s ? [s] : []; })(),
    ...(extra > 0 ? [notOnSlide(extra)] : []),
  ];

  const size = typeSize('dense');
  const textH = (t: string, w: number): number => measure.lines(t, size, false, w - 2 * L.pad) * L.lineHeight + 2 * L.pad;
  const rowText = (r: Row): string => (r.kind === 'status' ? r.text : r.edited ? r.text! : partsText(r.card));
  // A row that does not fit is left off (never a family's own row); the count goes on the slide.
  let shown = printable;
  let foot = placeNotes(protectedOf(extraOf(shown)), [], [], measure, MAX_NOTE_BOX);
  const contentTop = L.labelsY + FLOW_LAYOUT.labelH;
  const fits = (rs: Row[], ft: typeof foot): boolean => {
    const bottom = FLOW_LAYOUT.bottom - noteBoxHeight(ft.box, measure);
    const a = rs.reduce((s, r) => s + textH(rowText(r), L.attention.w) + L.gap, 0);
    const w = (working.length ? working.map((x) => textH(x.text, L.working.w) + L.gap) : [textH(C07_NO_WORKING, L.working.w)]).reduce((s, h) => s + h, 0);
    return contentTop + a <= bottom + 1e-9 && contentTop + w <= bottom + 1e-9;
  };
  while (!fits(shown, foot)) {
    // The last row that is not the only row of its family gives way.
    const k = [...shown].reverse().findIndex((r) => r.family === null || shown.some((x) => x !== r && x.family === r.family));
    if (k < 0) throw new Error('C-07: the rows of the three families do not fit the slide');
    shown = shown.filter((_r, i) => i !== shown.length - 1 - k);
    foot = placeNotes(protectedOf(extraOf(shown)), [], [], measure, MAX_NOTE_BOX);
  }

  const slide = pptx.addSlide();
  addChrome(slide, { title: C07_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const overflowNotes: string[] = [];
  addOverflow(slide, foot.overflow, overflowNotes);
  const reserve = noteBoxHeight(foot.box, measure);
  if (foot.box.length > 0) {
    const h = reserve - C21_LAYOUT.noteBoxGap;
    slide.addText(foot.box.join(' '), {
      ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C07_ID} notes`,
    });
  }
  insightBox(slide, L.banner, { label: C07_BANNER_LABEL, text: C07_NO_VERDICT, name: `${C07_ID} verdict` });
  const factsOut: C07Result['facts'] = [];
  f.facts.forEach((x, i) => {
    const row = Math.floor(i / L.tiles.perRow);
    const col = i % L.tiles.perRow;
    const display = x.figure ? x.figure.display : DASH;
    kpiTile(slide, 13 + col * (KPI.w + L.tiles.colGap), L.tiles.y + row * (KPI.h + L.tiles.rowGap), { display, label: xmlSafe(x.label), name: `${C07_ID} ${x.id}` });
    factsOut.push({ id: x.id, text: displayText(display) });
  });
  sectionLabel(slide, L.working.x, L.labelsY, L.working.w - 13, { text: C07_WORKING, name: `${C07_ID} working label` });
  sectionLabel(slide, L.attention.x, L.labelsY, L.attention.w - 13, { text: C07_ATTENTION, name: `${C07_ID} attention label` });
  const box = (x: number, y: number, w: number, h: number, text: string | PptxTextRun[], name: string, italic = false): void => {
    slide.addText(text, {
      ...inchBox({ x, y, w, h }), fontFace: FONT, fontSize: size, color: colour('textBody'), italic, fill: { color: colour('sand') },
      align: 'left', valign: 'top', margin: [L.pad, L.pad, L.pad, L.pad], objectName: name,
    });
  };
  let y = contentTop;
  if (working.length === 0) box(L.working.x, y, L.working.w, textH(C07_NO_WORKING, L.working.w), C07_NO_WORKING, `${C07_ID} working none`, true);
  working.forEach((x, i) => { const h = textH(x.text, L.working.w); box(L.working.x, y, L.working.w, h, x.text, `${C07_ID} working ${i + 1}`); y += h + L.gap; });
  y = contentTop;
  shown.forEach((r, i) => {
    const t = rowText(r);
    const h = textH(t, L.attention.w);
    box(L.attention.x, y, L.attention.w, h, r.kind === 'status' || r.edited ? t : partsRuns(r.card), `${C07_ID} attention ${i + 1}`, r.kind === 'status');
    y += h + L.gap;
  });
  const covered = (Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).filter((fam) => shown.some((r) => r.family === fam));
  return {
    pages: 1, working: working.map((x) => x.card.key), attention: shown.map((r) => (r.kind === 'card' ? r.card.key : `status:${r.family}`)),
    covered, facts: factsOut, footnotes: [foot.text], boxes: [foot.box], overflowNotes, charts: [],
  };
}

/** A generated card as its labelled parts (Evidence, Diagnosis, Implication, Action), as section 3 lists them. */
export function partsText(card: ObservationCard): string {
  return card.parts.map((p) => `${p.label}: ${p.text}`).join(' ');
}
function partsRuns(card: ObservationCard): PptxTextRun[] {
  return card.parts.flatMap((p, i) => [
    { text: `${p.label}: `, options: { bold: true } },
    { text: i < card.parts.length - 1 ? `${p.text} ` : p.text },
  ]);
}

/** C-07 for one scope's run and facts, as a content renderer of the frame builder. */
export function c07Renderer(input: C07Input, scopeLabel: string, asOnText: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C07_ID) throw new Error(`the C-07 renderer cannot draw ${slide.id}`);
    const r = renderC07(pptx, input, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText });
    return { pages: r.pages, charts: r.charts };
  };
}
