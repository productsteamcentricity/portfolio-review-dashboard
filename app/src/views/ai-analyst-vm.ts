// W-178: the AI Analyst's view-model (parity row U-32; the live page's renderAIAnalyst, 11_app_ui.js), shared by the screen
// (ui/sections/s6-ai-analyst.tsx), the C-40 slides and the workbook's AI Analyst sheet, so the three cannot disagree: one
// computation (engine/ai-analyst), every word and figure as text here. Pure.

import { appProse } from '../model/prose.ts';
import type { AiaAction, AiaRec, AiaResult, Signal, SignalId, Verdict } from '../engine/ai-analyst/types.ts';
import type { DisplayUnit } from '../model/review.ts';
import { formatAmount, noUnitLine } from '../engine/ai-analyst/text.ts';
import { ABSENCE_SENTENCE, ABSENCE_SLOT } from './screener-slot.ts';

/** CR-0041: said of a plan made without the pack, in the same words on the slide, the screen and the workbook. */
export const PROVISIONAL_PLAN = 'Provisional: prepared without the MF Screener pack; the plan can change once it is loaded.';

/** The live page's action order (REBAL_ACTIONS). */
export const AIA_ACTIONS = ['Exit', 'Partial Rebalance', 'Retain', 'New Addition', 'Top-Up'] as const;
export type AiaBoxAction = (typeof AIA_ACTIONS)[number];

export const AIA = {
  title: 'Centricity AI Analyst',
  /** The live page's own words for what the draft is (its caveat and the deck's footnote). */
  draft: 'This is a draft for the adviser to review, not an instruction. Every figure is computed in the browser from the loaded portfolio and the embedded reference data.',
  noReview: 'Upload a base file to run the AI Analyst.',
  failed: 'The AI Analyst could not run: ',
  apply: 'Apply plan to Portfolio Rebalancing',
  applyHelp: 'Writes these actions, amounts and destinations into the Rebalancing plan below, where you can edit them.',
  applied: 'Applied to the Rebalancing plan.',
  tableHelp: '“Total CMV of the fund” is the whole position — Regular and Direct plans together where both are held. For a destination it is the value after the trade.',
  method: 'Methodology, weights and data vintages',
  howToRead: 'How to read this.',
  notAssessedSub: 'Too little reference data to form a view. Listed rather than omitted.',
  open: 'Show the AI Analyst draft',
} as const;

const plural = (n: number, one: string, many: string = `${one}s`): string => (n === 1 ? one : many);

export type AiaKpi = { value: string; label: string };
export type AiaEffect = { text: string; tone: 'better' | 'worse' | 'same' | 'plain' };
export type AiaBox = { action: AiaBoxAction; n: number; amount: string };
export type AiaPairRow = {
  key: string; first: boolean; span: number;
  src: { name: string; sub: string; score: string; release: string; cmv: string; action: AiaAction } | null;
  dest: { name: string; sub: string; score: string; amount: string; after: string; was: string | null } | null;
  /** The source's reason in place of a destination, when none could be funded. */
  none: string | null;
};
export type AiaPairBlock = { key: string; rows: AiaPairRow[]; rationale: string };
export type AiaTotal = { label: string; sub: string; release: string; cmv: string; dests: string; invested: string; unplaced: string | null; destCmv: string };
export type AiaCard = {
  key: string; action: AiaAction; name: string; meta: string; open: boolean;
  chips: { label: string; verdict: Verdict }[];
  rationale: { kind: string; text: string }[];
  evidence: { label: string; verdict: string; tone: Verdict; weight: string; text: string }[];
  dests: { name: string; kind: string; amount: string; share: string; why: string }[];
};
export type AiaNaRow = { key: string; name: string; client: string; product: string; value: string; weight: string; reason: string };

export type AiaScreenVM =
  | { kind: 'none'; text: string }
  | { kind: 'failed'; text: string }
  | { kind: 'nothing'; text: string }
  | {
      kind: 'draft';
      unit: DisplayUnit;
      packNote: string | null;
      kpis: AiaKpi[];
      effect: AiaEffect[];
      boxes: AiaBox[];
      /** D514: the sales and the purchases left out because they come to no unit, a sentence each. */
      noUnits: string | null;
      blocks: AiaPairBlock[];
      total: AiaTotal | null;
      tableNote: string;
      empty: string | null;
      cardsHead: string | null;
      cards: AiaCard[];
      notAssessed: AiaNaRow[];
      method: { rows: string[][]; how: string; caveats: string[] };
    };

const scoreOf = (r: AiaRec): { score: number | null; rank: string } => {
  const g = r.signals.find((s) => s.id === 'score');
  const e = (g?.evidence ?? {}) as { score?: number; rank?: number; of?: number };
  return { score: e.score ?? null, rank: e.rank != null && e.of != null ? `${e.rank}/${e.of}` : '' };
};
/** The live page's score cell: "71.20 rank 3/40", or "not ranked"; "no pack loaded" when no MF Screener pack is (D-026). */
export function scoreText(score: number | null, rank: string, pack: boolean): string {
  if (score === null) return pack ? 'not ranked' : 'no pack loaded';
  return `${score.toFixed(2)}${rank ? ` rank ${rank}` : ''}`;
}

/** Action counts and amounts, as the live boxes: a destination fund counted once per kind, its amounts summed. */
export function aiaBoxes(P: AiaResult, unit: DisplayUnit): AiaBox[] {
  const cnt = new Map<string, { n: number; cr: number }>(AIA_ACTIONS.map((a) => [a, { n: 0, cr: 0 }]));
  for (const r of P.recs) { const c = cnt.get(r.action)!; c.n++; c.cr += r.release; }
  const seen = new Set<string>();
  for (const r of P.recs) for (const d of r.destinations) {
    const c = cnt.get(d.kind)!;
    if (!seen.has(`${d.kind}|${d.name}`)) { seen.add(`${d.kind}|${d.name}`); c.n++; }
    c.cr += d.amount;
  }
  const eps = P.eps ?? 0;
  return AIA_ACTIONS.map((a) => { const c = cnt.get(a)!; return { action: a, n: c.n, amount: c.cr > eps ? formatAmount(c.cr, unit) : '' }; });
}

/** The portfolio-level effect, a worse figure said as worse (KI-120: each AMC figure named with its own house). */
export function aiaEffect(P: AiaResult): AiaEffect[] {
  const sm = P.summary!;
  const out: AiaEffect[] = [];
  const mark = (label: string, a: number | null, b: number | null, whoA = '', whoB = ''): void => {
    if (a === null || b === null) return;
    const better = b < a - 0.005, worse = b > a + 0.005;
    out.push({ tone: worse ? 'worse' : better ? 'better' : 'same', text: `${label} ${whoA ? `${whoA} ` : ''}${a.toFixed(2)}% → ${whoB ? `${whoB} ` : ''}${b.toFixed(2)}%${worse ? ' (worse)' : better ? '' : ' (unchanged)'}` });
  };
  mark('highest overlap, including hybrid funds:', sm.overlapBefore, sm.overlapAfter);
  const bw = sm.amcBeforeWho, aw = sm.amcAfterWho;
  if (bw && aw && bw !== aw) mark('largest AMC', sm.amcBefore, sm.amcAfter, bw, aw);
  else mark(`largest AMC${aw ? ` (${aw})` : ''}`, sm.amcBefore, sm.amcAfter);
  out.push({ tone: 'plain', text: `funds ${sm.fundsBefore} → ${sm.fundsAfter}` });
  return out;
}

export function aiaKpis(P: AiaResult, unit: DisplayUnit): AiaKpi[] {
  const sm = P.summary!;
  const eps = P.eps ?? 0;
  return [
    { value: formatAmount(sm.released, unit), label: `released across ${sm.sources} ${plural(sm.sources, 'holding')}` },
    { value: formatAmount(sm.deployed, unit), label: `redeployed${sm.destinations ? ` · ${sm.destinations} new ${plural(sm.destinations, 'fund')}` : ''}${sm.unfunded > eps ? ` · ${formatAmount(sm.unfunded, unit)} unplaced` : ''}` },
    { value: `${sm.assessed} of ${sm.holdings}`, label: `holdings assessed${sm.notAssessed ? ` · ${sm.notAssessed} with too little data` : ''}` },
  ];
}

const NO_DEST = 'No destination could be funded within the allocation, concentration and product-class constraints.';
const noUnitText = (recs: readonly AiaRec[]): string | null => recs.flatMap((r) => (r.noUnits ?? []).map(noUnitLine)).join(' ') || null;

/** The acting holdings (not Retain) and the retained ones that receive a top-up (the live page's split). */
export function aiaActing(P: AiaResult): { acting: AiaRec[]; retainedFully: AiaRec[]; retainedTouched: AiaRec[] } {
  const topUps = new Set<string>();
  for (const r of P.recs) for (const d of r.destinations) if (d.kind === 'Top-Up') topUps.add(d.name);
  return {
    acting: P.recs.filter((r) => r.action !== 'Retain'),
    retainedFully: P.recs.filter((r) => r.action === 'Retain' && !topUps.has(r.name)),
    retainedTouched: P.recs.filter((r) => r.action === 'Retain' && topUps.has(r.name)),
  };
}

export function aiaPairs(P: AiaResult, unit: DisplayUnit): { blocks: AiaPairBlock[]; total: AiaTotal | null; nDest: number } {
  const m = (v: number): string => formatAmount(v, unit);
  const { acting } = aiaActing(P);
  const blocks = acting.map((r, i): AiaPairBlock => {
    const sc = scoreOf(r);
    const span = Math.max(1, r.destinations.length);
    const src = {
      name: r.name, sub: `${r.client} · ${r.amc}${r.merged ? ` · ${r.plans.join(' + ')} plans combined` : ''}`, score: scoreText(sc.score, sc.rank, P.packLoaded),
      release: m(r.release), cmv: m(r.cmv), action: r.action,
    };
    const rationale = r.rationale.map((x) => x.text).join(' ');
    if (!r.destinations.length) return { key: `s${i}`, rationale, rows: [{ key: `s${i}d0`, first: true, span, src, dest: null, none: r.degraded || noUnitText([r]) || NO_DEST }] };
    return {
      key: `s${i}`, rationale,
      rows: r.destinations.map((d, k) => ({
        key: `s${i}d${k}`, first: k === 0, span, src: k === 0 ? src : null, none: null,
        dest: {
          name: d.name, sub: `${d.kind}${d.desc?.cat ? ` · ${d.desc.cat}` : ''}`,
          score: scoreText(d.desc?.score ?? null, d.desc?.rank != null && d.desc.of != null ? `${d.desc.rank}/${d.desc.of}` : '', P.packLoaded),
          amount: m(d.amount), after: m((d.heldCmv || 0) + d.amount), was: d.kind === 'Top-Up' && d.heldCmv > 0 ? `was ${m(d.heldCmv)}` : null,
        },
      })),
    };
  });
  if (!acting.length) return { blocks, total: null, nDest: 0 };
  let rel = 0, src = 0, inv = 0, unplaced = 0;
  const destFinal = new Map<string, number>();
  for (const r of acting) {
    rel += r.release; src += r.cmv; unplaced += r.unfunded || 0;
    for (const d of r.destinations) { inv += d.amount; destFinal.set(d.name, (destFinal.get(d.name) ?? d.heldCmv ?? 0) + d.amount); }
  }
  const nDest = destFinal.size;
  const destCmv = [...destFinal.values()].reduce((a, b) => a + b, 0);
  return {
    blocks, nDest,
    total: {
      label: 'GRAND TOTAL', sub: `${acting.length} ${plural(acting.length, 'fund')} rebalanced`, release: m(rel), cmv: m(src),
      dests: `${nDest} ${plural(nDest, 'destination')}`, invested: m(inv), unplaced: unplaced > (P.eps ?? 0) ? `${m(unplaced)} unplaced` : null, destCmv: m(destCmv),
    },
  };
}

/** A signal's verdict in a word. CR-0076: an arbitrage fund is in no overlap by rule, which is no want of data. */
const VERDICT_WORD = (g: Signal): string => (g.verdict !== 'na' ? g.verdict : g.evidence.leftOut === true ? 'left out' : 'no data');

export function aiaCards(P: AiaResult, unit: DisplayUnit): AiaCard[] {
  const m = (v: number): string => formatAmount(v, unit);
  return aiaActing(P).acting.map((r, i) => ({
    key: `c${i}`, action: r.action, name: r.name, open: i < 3,
    meta: `${r.client} · ${r.amc} · ${r.wt.toFixed(2)}% of portfolio${r.release > 0 ? ` · release ${m(r.release)}` : ''} · composite ${r.composite === null ? '—' : r.composite.toFixed(0)}/100 · assessed on ${r.assessed} of ${r.of} signals`,
    chips: r.signals.map((g) => ({ label: `${g.label}${g.verdict === 'na' ? ` — ${VERDICT_WORD(g)}` : ''}`, verdict: g.verdict })),
    rationale: r.rationale.map((x) => ({ kind: x.kind, text: x.text })),
    evidence: r.signals.map((g: Signal) => ({ label: g.label, verdict: VERDICT_WORD(g), tone: g.verdict, weight: g.verdict === 'na' ? '—' : `${g.weight}%`, text: g.text })),
    dests: r.destinations.map((d) => ({ name: d.name, kind: d.kind, amount: m(d.amount), share: r.release > 0 ? `${((d.amount / r.release) * 100).toFixed(1)}%` : '—', why: d.why })),
  }));
}

export function aiaMethod(P: AiaResult): { rows: string[][]; how: string; caveats: string[] } {
  const w = P.weights, v = P.vintages;
  const rows = [
    ['1', 'Fund Score / rank in category', `${w.score}%`, P.packLoaded ? `MF Screener data pack, cycle ${v.ranks || '—'}` : 'MF Screener data pack: not loaded'],
    ['2', 'Consistency; XIRR vs benchmark XIRR', `${w.perf}%`, `${P.xirrFromIrr ? 'Transactions (IRR) file for a holding matched to it, else the base file' : 'Base file'}, and scheme returns ${v.performance || '—'}`],
    ['3', 'Risk-reward ratios vs category peers', `${w.risk}%`, `Risk ratios, ${v.risk || '—'}; funds under five years old not used`],
    ['4', 'Overlap (<15 Low · 15–30 Moderate · 30–50 High · >50 Very High)', `${w.overlap}%`, `Look-through analytics, ${v.analytics || '—'}`],
    ['5', 'Fund-management change', `${w.mgr}%`, `Fund manager history, ${v.fmgr || '—'}`],
    ['6', `Weight in the portfolio (${P.band[0]}–${P.band[1]}%)`, `${w.weight}%`, 'This portfolio'],
    ['7', 'LTCG available; exit load', `${w.tax}%`, 'Taxation tab; exit load not held'],
    ['8', 'Post-rebalancing impact', `${w.impact}%`, 'Simulated from this plan'],
  ];
  const how = 'Weights are renormalised over the signals that could actually be assessed, so a fund with no score or no manager history is judged on the rest and is never penalised for the gap. '
    + 'A full redemption needs at least two independent faults of the fund, one of them from rules 1–4, and a funded destination — no single metric can trigger one. '
    + `AMC concentration is assessed at the ${P.amcCap}% Centricity house cap, on the mutual-fund book. Product class is never crossed.`;
  return { rows, how, caveats: P.caveats };
}

export function aiaScreenVM(P: AiaResult | null | undefined, error: string | null | undefined, unit: DisplayUnit | null): AiaScreenVM {
  if (error) return { kind: 'failed', text: AIA.failed + error };
  if (!P || unit === null) return { kind: 'none', text: AIA.noReview };
  if (!P.ok) return { kind: 'nothing', text: P.reason || 'Nothing to analyse.' };
  const { acting, retainedFully, retainedTouched } = aiaActing(P);
  const pairs = aiaPairs(P, unit), noUnits = noUnitText(P.recs);
  const tableNote = `${AIA.tableHelp} The grand total sums the source columns and the amount invested down the page; the destination CMV is totalled over the ${pairs.nDest} distinct destination ${plural(pairs.nDest, 'fund')}, because a fund fed by more than one source appears on more than one line.`
    + (retainedFully.length ? ` ${retainedFully.length} ${plural(retainedFully.length, 'holding')} are retained in full and are not listed here.` : '')
    + (retainedTouched.length ? ` ${retainedTouched.length} retained ${plural(retainedTouched.length, 'holding is', 'holdings are')} shown as a destination because they receive a top-up.` : '');
  const naRows = P.notAssessed.map((x, i) => ({ key: `n${i}`, name: x.name, client: x.client, product: x.product, value: formatAmount(x.cmv, unit), weight: `${x.wt.toFixed(2)}%`, reason: x.reason }));
  return {
    kind: 'draft', unit,
    packNote: P.packLoaded ? null : `${PROVISIONAL_PLAN} ${ABSENCE_SENTENCE}. ${ABSENCE_SLOT} Without it no holding is assessed on the Fund Score and no new fund is proposed: both need the pack's scores and ranks. Top-ups of funds already held are still proposed.`,
    kpis: aiaKpis(P, unit), effect: aiaEffect(P), boxes: aiaBoxes(P, unit), noUnits, blocks: pairs.blocks, total: pairs.total, tableNote,
    empty: acting.length ? null : `No ${noUnits ? 'other ' : ''}holding meets the criteria for an exit or a partial rebalance.${P.summary!.assessed ? ` All ${P.summary!.assessed} assessed holdings are retained in full.` : ''}`,
    cardsHead: acting.length ? `${acting.length} being acted on, ordered by how many signals agree` : null,
    cards: aiaCards(P, unit), notAssessed: naRows, method: aiaMethod(P),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The workbook's AI Analyst sheet (live 08_exporters.js 'AI Analyst'): one row per holding with every signal's verdict and
// the number it rests on; acted-on first, then the retained ones; not assessed; method and caveats. Amounts in the unit.

export const AIA_SIGNALS: ReadonlyArray<[SignalId, string]> = [['score', 'Fund Score'], ['perf', 'Performance'], ['risk', 'Risk-reward'], ['overlap', 'Overlap'],
  ['mgr', 'Manager'], ['weight', 'Weight'], ['tax', 'Tax'], ['impact', 'Impact']];

export type AiaSheetCell = string | number | null;
export function aiaSheetRows(P: AiaResult, unit: DisplayUnit): AiaSheetCell[][] {
  const k = unit === 'lakh' ? 100 : 1;
  const u = unit === 'lakh' ? 'L' : 'Cr';
  const head: AiaSheetCell[] = ['Holding', 'Client', 'AMC', 'Product', 'Category', `CMV (${u})`, 'Weight %', 'Composite', 'Signals assessed', 'Of', 'Concurring faults',
    'Action', `Release (${u})`, 'Release %', 'Target weight %', 'Destinations', 'Rationale'];
  for (const [, l] of AIA_SIGNALS) head.push(`${l} verdict`, `${l} evidence`);
  const rows: AiaSheetCell[][] = [head];
  const { retainedFully } = aiaActing(P);
  const held = new Set(retainedFully);
  const acting = P.recs.filter((r) => !held.has(r));
  for (const r of [...acting, ...retainedFully]) {
    const row: AiaSheetCell[] = [r.name, r.client, r.amc, r.product, r.category, r.cmv * k, r.wt, r.composite, r.assessed, r.of, r.conviction, r.action, r.release * k, r.releasePct,
      r.targetWt === null ? '' : r.targetWt, r.destinations.map((d) => `${d.name} ${formatAmount(d.amount, unit)}`).join('; '), r.rationale.map((x) => x.text).join(' ')];
    for (const [id] of AIA_SIGNALS) {
      const g = r.signals.find((s) => s.id === id);
      row.push(g ? VERDICT_WORD(g) : '', g ? g.text : '');
    }
    rows.push(row);
  }
  rows.push([]);
  rows.push([`Of the rows above, ${acting.length} are being acted on and ${retainedFully.length} are retained in full — the latter are excluded from the tab and the deck, and kept here for the record.`]);
  if (P.notAssessed.length) {
    rows.push([], ['Not assessed — too little reference data to form a view'],
      ['Holding', 'Client', 'AMC', 'Product', '', `CMV (${u})`, 'Weight %', '', 'Signals assessed', 'Of', '', '', '', '', '', '', 'Why not']);
    for (const x of P.notAssessed) rows.push([x.name, x.client, x.amc, x.product, '', x.cmv * k, x.wt, '', x.assessed, x.of, '', '', '', '', '', '', x.reason]);
  }
  const v = P.vintages;
  rows.push([], ['Method and caveats'], ['AMC cap applied', `${P.amcCap}% of the mutual-fund book`], ['Per-fund band', `${P.band[0]}%–${P.band[1]}%`],
    ['Signal weights', AIA_SIGNALS.map(([id, l]) => `${l} ${P.weights[id]}%`).join('; ')],
    ...(P.packLoaded ? [] : [['Provisional', PROVISIONAL_PLAN]]),
    ['Data vintages', `ranks ${P.packLoaded ? v.ranks || '—' : 'not loaded'}; manager history ${v.fmgr || '—'}; performance ${v.performance || '—'}; analytics ${v.analytics || '—'}`]);
  for (const c of P.caveats) rows.push(['', c]);
  // D-029: the app's sentences without long dashes; a holding's name (the first cell of a table row) stays as loaded
  return rows.map((r) => r.map((c, i) => (typeof c === 'string' && !(i === 0 && r.length > 2) ? appProse(c) : c)));
}
