// covers: AC-20 BR-9.1 BR-14.1
// Acceptance case AC-20, PowerPoint editability and rendering, the automated part (a PROOF piece: tests only, no app code).
// An invented family goes through the real store as an analyst would (tests/helpers/full-review.ts runFamily over W-86's
// tests/helpers/two-families.ts): base file, the month's monitors, an IRR file and a Screener pack; then, in Review Only
// mode (the store's default and the only mode built), the full deck of the picker, section 2's slide and every section
// download the picker offers, once for the family scope and once for one client (the holdings sheet C-21 is drawn for one
// client). Every part of every package is read as zip/XML (tests/helpers/unzip.ts, slide-inventory.ts, pptx-package.ts);
// PowerPoint and Excel are never started. Each clause of the row is classed: met (asserted), EXPECTED GAP (today's deck
// does not meet it: today's behaviour is asserted, exactly, so the suite stays green, and the gap is reported), or NOT
// TESTABLE YET (the part is not built; never counted as passed). Opening the deck in PowerPoint without a repair prompt is
// the owner's manual Office acceptance; this file runs every package check whose failure would make PowerPoint offer one.
//
// The documents' words:
//   docs/new-build/08-regression-test-plan.md, row AC-20:
//     "| AC-20 PowerPoint editability and rendering | `ac-20-pptx-editability.test.ts`, `integration/export-isolation.test.ts`
//      + Office acceptance | `family-a` RO and RB decks; `family-a` then `family-b` in one session; `family-a` with
//      `cg-statement` loaded | Build and inspect | Every chart native with an embedded workbook; every data table native;
//      pictures only for supplied artwork and logos; Cambria; every text run at its role's token size (body and tables 9 pt,
//      8 pt only in components declared dense); legend colours by category; no object outside the content area; **no
//      overlap** between objects except each component's declared layering; **no unintended watermark** (no rotated or
//      semi-transparent text, no background picture on a master or layout, the "Preview build" marker present only on
//      preview builds); **no excessive text boxes, redundant shapes or duplicated metrics** (per-component text-box budget,
//      no empty or zero-size text boxes, no two shapes with the same geometry and fill, each metric of the cross-output
//      registry printed at most once per slide except declared repeats such as a page's grand total); **no stale client
//      data**: after loading `family-b`, no `family-a` label, name or amount in slide text, notes, alternative text or
//      embedded chart workbooks of the deck (and the same check on the workbook); with `cg-statement` loaded, no PAN-shaped
//      string anywhere in the deck (D-036; the import record, model, audit and workbook checks run in M7); opens in
//      PowerPoint without repair (local) | M9 |"
//   docs/new-build/05-feature-parity-matrix.md:
//     "| AC-20 | PowerPoint editability and rendering | `acceptance/ac-20-pptx-editability.test.ts` + Office acceptance | not
//      started |"
//     "| BR-9.1 | Cambria, 9 pt, fixed legends, grey borders, native editable components, no placeholder images | tokens,
//      components | `acceptance/ac-20` | not started |"
//     "| BR-14.1 | PowerPoint QA list (incl. no overlaps, no unintended watermarks, no stale client data) | `tests/exports/pptx/`;
//      `deck-design-system.md` §8 | `acceptance/ac-20`; `integration/export-isolation.test.ts` (does not exist yet); "no stale
//      client data" is covered by `workflows/w-09-family-switch.test.ts` (PR #171: every slide text and note, every chart
//      workbook, every workbook cell and the download names after a family switch); the rest of the QA list (overlaps,
//      watermarks) is not covered, KI-413 | in progress |"
//   docs/new-build/deck-design-system.md (the deck design system the row points to):
//     §1 "Content area | x 13 to 947 pt; y 70 to 495 pt"; "No object may extend below the footnote line (y 495 pt) or outside
//      x 13 to 947 pt; a test checks every slide." The footer band "carries "Preview build, not for client use" ... exactly
//      when the build channel is preview".
//     §2.2 the type scale, "Cambria throughout": slide title 22 pt bold; title slide 28 pt (report name, date) and 54 pt
//      (family label); divider title 40 pt; panel heading 11 pt; KPI value / label 13.5 / 7.5 pt; snapshot figure / caption
//      15 / 7.5 pt; body 9 pt, "narrative observation slides 10 to 11 pt justified, bold lead sentence (Q-44)"; table header
//      and body 9 pt, "8 pt only in components declared dense (C-19, the C-20 fund list, Q-43)"; footnote 8 pt italic.
//      "The type scale lives in `app/src/config/tokens.json` under the key `type` ... Every text run's size must equal the
//      token for its role in this table; a size that is not a token, or 8 pt body text in a component not declared dense,
//      fails the QA check (section 8 item 3)."
//     §3 building blocks: "Facts strip (RO Snapshot) ... (value 11 pt bold, label 7.5 pt)"; "Verdict banner ... label,
//      headline 11.5 pt bold, one sentence 10.5 pt"; "Attention row ... diagnosis 10 pt bold; evidence 8.5 pt".
//     §2.4 charts "native, editable, with embedded workbooks"; colours "fixed by category name ... written per data point";
//      pie outlines "0.75 pt grey75 (#BFBFBF) on every slice and on the series ... A pie of one slice has no outline".
//     §8, the QA list: items 2 (native charts, tables; pictures only for C-01, C-04 and the logos), 3 (fonts, sizes, legend
//      colours, outlines), 4 (content area; footnote on content slides), 5 (no overlapping objects except declared
//      layering), 6 (no unintended watermark), 7 (text-box budget; no empty, zero-size or off-slide text box; no two shapes
//      with identical geometry and fill; metrics once per slide), 11 (no stale client data: export-isolation.test.ts), 12
//      (local Office acceptance: opens without repair; manual).
//   app/src/config/tokens.json: "font": "Cambria, Georgia, 'Times New Roman', serif"; "type": title 22, panelHeading 11,
//     tableCaption 8.5, kpiValue 13.5, kpiLabel 7.5, body 9, table 9, dense 8, footnote 8, legend 9, chartLabel 9,
//     sectionBand 9.5, insightLabel 8.5, insightText 9.5, titleSlideName 54, dividerTitle 40 (W-109a, decision D9), titleSlideReport 28 (W-120, C-02).
//
// How a role is told from the XML: every shape the deck writes carries its component's name (`objectName`, read back as
// p:cNvPr/@name: "chrome title", "C-08 kpi cmv value", "C-15 sectors table"); the role of each name is set out in ROLE_OF
// below from §2.2 and §3. A run styled as a footnote (italic, colour textFootnote #6B6B6B) is a footnote run whatever its
// shape (the data-quality lines inside C-07 and C-13 boxes). Where tokens.json has no key for a §2.2 or §3 size, the
// document's size is used and the missing token is reported.
//
// The family (invented; the three look-through funds are public scheme names of the committed reference data, as W-86's
// families use them, so that the analytics, debt and overlap slides are drawn): clients "AQZ Client One" and "AQZ Client
// Two", adviser "AQZ Adviser"; rupees:
//     holding                          client  asset    CMV          invested
//     MF_NAME (a large cap fund)       One     Equity   2,50,00,000  2,00,00,000
//     MF2_NAME (a flexi cap fund)      One     Equity   1,80,00,000  1,50,00,000
//     DEBT_NAME (a corporate bond fund) Two    Debt     1,20,00,000  1,10,00,000
//     AQZ Balanced Advantage Fund      One     Hybrid     60,00,000    55,00,000
//     AQZ Value Strategy PMS (PMS)     Two     Equity     70,00,000    60,00,000
//     MATCHED_LIQUID (Debt, Liquid Fund)  Two  Debt        30,00,000    29,00,000
//     MATCHED_FLEXI (Equity, Flexi Cap)   One  Equity      40,00,000    35,00,000
//     MATCHED_INDEX (Equity, Index Fund)  One  Equity      20,00,000    18,00,000
//   W-134 (D87, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the last three are
//   entries of the app's embedded reference data (keys MATCHED_*), so the deck draws returns, benchmark rows and look-through
//   for them; no index value or return figure is copied into this file. All three: adviser ADV, AMC 'AQZ North Mutual Fund'.
//   CMV 7,70,00,000 = 7.70 Cr. The asset pie (C-08) by hand: Equity 2.50 + 1.80 + 0.70 + 0.40 + 0.20 = 5.60 / 7.70 = 72.7273%,
//   Debt 1.20 + 0.30 = 1.50 / 7.70 = 19.4805%, Hybrid 0.60 / 7.70 = 7.7922%; its embedded workbook holds the same three numbers.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FIT, sizesDown } from '../../app/src/exports/pptx/fit.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Shape, Slide, SlideInventory } from '../helpers/slide-inventory.ts';
import { chartDetail, slideInventory, parseXml, all, kid } from '../helpers/slide-inventory.ts';
import { bookRow, committedLookthroughSources } from '../helpers/lookthrough.ts';
import { loadSheetJS, REPO } from '../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { MF_NAME, MF2_NAME, deckText, familyWiring, pageLogos, type DeckText } from '../helpers/two-families.ts';
import { baseWith, runFamily, type FamilyRun } from '../helpers/full-review.ts';
import { FAULTS, faultLines, packageFaults, readPackage, rangeCells, targets, typeOf } from '../helpers/pptx-package.ts';
import { orderFaults } from '../helpers/bar-chart-checks.ts';
import { FUND_HEADER, BENCH_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { composition, vmOf } from '../exports/pptx/obs-sample.ts';
import { deckOf as deckOf2 } from '../exports/pptx/sheet-deck.ts';
import { deckInputsOf, deckSourceOf } from '../../app/src/ui/store.ts';
import { deckPlanOf, DECK_PREVIEW_MARKER } from '../../app/src/views/deck-picker-vm.ts';
import { buildPicker } from '../../app/src/exports/pptx/deck-picker.ts';
import { C08_LAYOUT } from '../../app/src/exports/pptx/components/C-08-allocation-slide.ts';
import type { SizeDeclaration, TextBoxBudget } from '../../app/src/exports/pptx/chrome.ts';
import { C07_LAYOUT, C07_SIZES } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { C11_LAYOUT } from '../../app/src/exports/pptx/components/C-11-amc-allocation.ts';
import { C09_SIZES, C10_SIZES, ENTITY_LAYOUT } from '../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { C13_LAYOUT, C13_SIZES, renderC13 } from '../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import closingPicture from '../../app/src/config/closing-picture.json' with { type: 'json' };
import { C01_LAYOUT } from '../../app/src/exports/pptx/components/C-01-cover.ts';
import { C06_LAYOUT } from '../../app/src/exports/pptx/components/C-06-closing.ts';
import { C03_LAYOUT } from '../../app/src/exports/pptx/components/C-03-section-divider.ts';
import { C05_SIZES } from '../../app/src/exports/pptx/components/C-05-disclaimer.ts';
import { C02_LAYOUT, C02_SIZES } from '../../app/src/exports/pptx/components/C-02-title.ts';
import { C15_LAYOUT } from '../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { C16_LAYOUT } from '../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { C17_LAYOUT } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { C21_LAYOUT } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { C22_LAYOUT, C22_SIZES } from '../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { C24_LAYOUT } from '../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { C34_LAYOUT } from '../../app/src/exports/pptx/components/C-34-taxation.ts'; // W-176
import { C13_GLANCE_SIZES } from '../../app/src/exports/pptx/components/C-13-glance.ts';
import { C14_SIZES, C14_TEXT_BOX_BUDGET } from '../../app/src/exports/pptx/components/C-14-swot.ts';
import { C20_LAYOUT, C20_SIZES } from '../../app/src/exports/pptx/components/C-20-portfolio-quants.ts';
import { C25_LAYOUT, C25_SIZES } from '../../app/src/exports/pptx/components/C-25-cost-analysis.ts'; // W-175
import { C12_LAYOUT, C12_SIZES } from '../../app/src/exports/pptx/components/C-12-ips-compliance.ts'; // W-180
import { C18_LAYOUT, C18_SIZES } from '../../app/src/exports/pptx/components/C-18-mf-overview.ts'; // W-181
import { C19_LAYOUT, C19_SIZES } from '../../app/src/exports/pptx/components/C-19-mf-analysis.ts'; // W-181
import { C44_LAYOUT, C44_SIZES } from '../../app/src/exports/pptx/components/C-44-portfolio-observations.ts'; // CR-0020
import { C45_LAYOUT, C45_SIZES } from '../../app/src/exports/pptx/components/C-45-funds-same-job.ts'; // CR-0020

type Tokens = { font: string; colour: Record<string, string>; category: Record<string, string>; liquidity: Record<string, string>; type: Record<string, number> };
const TOKENS = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'tokens.json'), 'utf8')) as Tokens;
const FACE = TOKENS.font.split(',')[0]!.trim();
// CR-0037: the client deck's own sizes are in deck-tokens.json, beside tokens.json (CR-0035)
const T: Record<string, number> = { ...TOKENS.type, ...(JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'deck-tokens.json'), 'utf8')) as Tokens).type };
const hex = (token: string): string => TOKENS.colour[token]!.slice(1).toUpperCase();

// ---- the family ---------------------------------------------------------------------------------------------------------
const ONE = 'AQZ Client One';
const TWO = 'AQZ Client Two';
const ADV = 'AQZ Adviser';
// W-117c (code review V-126a F3): a second distributor on the PMS row only, so the family deck carries the Distributor
// Allocation C-10 and every check of this test runs on it. No IRR row names it (the IRR file names ADV for One's fund).
const ADV2 = 'AQZ Adviser Two';
const DEBT_NAME = Object.keys(committedLookthroughSources().DEBT_ANALYTICS as Record<string, unknown>).sort().find((k) => /Corporate Bond Fund-Reg\(G\)/.test(k))!;
/** Entries of the embedded reference data (the month's Regular monitor holds them): the matched funds of the family. */
const MATCHED_LIQUID = 'Alpha Liquid Fund-Reg(G)';
const MATCHED_FLEXI = 'Alpha Flexi Cap Fund-Reg(G)';
const MATCHED_INDEX = 'Alpha Nifty 50 Index Fund-Reg(G)';
const row = (name: string, asset: string, mv: number, invested: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested, ...o });
const FAMILY: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, 20000000, { client: ONE, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F001', cat: 'Large Cap Fund' }),
  row(MF2_NAME, 'Equity', 18000000, 15000000, { client: ONE, dist: ADV, amc: 'AQZ South Mutual Fund', folio: 'AQZ-F002', cat: 'Flexi Cap Fund' }),
  row(DEBT_NAME, 'Debt', 12000000, 11000000, { client: TWO, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F003', cat: 'Corporate Bond Fund' }),
  row('AQZ Balanced Advantage Fund', 'Hybrid', 6000000, 5500000, { client: ONE, dist: ADV, amc: 'AQZ South Mutual Fund', folio: 'AQZ-F004', cat: 'Balanced Advantage Fund' }),
  row('AQZ Value Strategy PMS', 'Equity', 7000000, 6000000, { client: TWO, dist: ADV2, product: 'PMS', folio: 'AQZ-F005' }),
  // W-134: three funds the reference data recognises (matched): a Debt / Liquid Fund, two Equity (Flexi Cap, Index Fund).
  row(MATCHED_LIQUID, 'Debt', 3000000, 2900000, { client: TWO, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F006', cat: 'Liquid Fund' }),
  row(MATCHED_FLEXI, 'Equity', 4000000, 3500000, { client: ONE, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F007', cat: 'Flexi Cap Fund' }),
  row(MATCHED_INDEX, 'Equity', 2000000, 1800000, { client: ONE, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F008', cat: 'Index Fund' }),
];
const IRR = toWorkbook(loadSheetJS(), [
  { name: 'SI Xirr', rows: [FUND_HEADER,
    fundRow(ONE, MF_NAME, 'AQZ-F001', 'Equity', dateCell(2024, 3, 11), 'Purchase', null, 50, -20000000, ADV),
    fundRow(ONE, MF_NAME, 'AQZ-F001', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 25000000, ADV),
  ] },
  { name: 'SI Bmxirr', rows: [BENCH_HEADER,
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2024, 3, 11), 'AQZ Sample Index', -20000000],
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2026, 9, 30), 'AQZ Sample Index', 24000000],
  ] },
]);

// ---- the decks ------------------------------------------------------------------------------------------------------------
type Deck = { label: string; bytes: Uint8Array; inv: SlideInventory; text: DeckText };
type Run = { scope: string; run: FamilyRun; decks: Deck[] };

async function deckOf(label: string, bytes: Uint8Array): Promise<Deck> {
  return { label, bytes, inv: await slideInventory(bytes, loadPptxGenJS().JSZip as never), text: await deckText(bytes) };
}

/** The family through the store, then the full deck, section 2's slide and every section download of the picker. */
async function runScope(scope: 'family' | 'client one'): Promise<Run> {
  const run = await runFamily({ baseName: 'aqz-family.xlsx', base: baseWith(FAMILY), irr: IRR, pack: true, ...(scope === 'client one' ? { scopeClient: ONE } : {}) });
  const decks: Deck[] = [await deckOf(`${scope} full deck`, run.files.full.bytes), await deckOf(`${scope} section 2 slide`, run.files.slide.bytes)];
  const { w } = familyWiring();
  for (const d of buildPicker(deckPlanOf(deckInputsOf(run.state)!).manifest).downloads) {
    const src = deckSourceOf(run.state, { kind: 'section', sectionId: d.sectionId })!;
    const out = await w.exportFrameDeck!(src.input, src.req, src.logo);
    if (out.kind !== 'deck') throw new Error(`${d.sectionId}: ${out.kind}`);
    decks.push(await deckOf(`${scope} section download ${d.sectionId}`, w.last.pptx!.bytes));
  }
  return { scope, run, decks };
}
/**
 * W-133 (D85 (1) and D86, the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): the
 * family's performance buckets have no fund to show, so its C-22 slides draw no table (D84 (b)). A dedicated one-fund family
 * (a matched Liquid fund with its benchmark) gives a drawn C-22 table, and its Annexure download (CR-0035) goes through
 * every package check below.
 */
async function runPerf(): Promise<Run> {
  const run = await runFamily({ baseName: 'aqz-perf.xlsx', base: baseWith([row('Alpha Liquid Fund-Reg(G)', 'Debt', 3000000, 2900000, { client: ONE, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-P001', cat: 'Liquid Fund' })]) });
  const { w } = familyWiring();
  const src = deckSourceOf(run.state, { kind: 'section', sectionId: 'annexure' })!;
  const out = await w.exportFrameDeck!(src.input, src.req, src.logo);
  if (out.kind !== 'deck') throw new Error(`one-fund family: ${out.kind}`);
  return { scope: 'one fund', run, decks: [await deckOf('one fund section download annexure', w.last.pptx!.bytes)] };
}
const RUNS = (() => {
  let p: Promise<Run[]> | null = null;
  return () => (p ??= Promise.all([runScope('family'), runScope('client one'), runPerf()]));
})();
const DECKS = async (): Promise<Deck[]> => (await RUNS()).flatMap((r) => r.decks);

// ---- reading a slide -------------------------------------------------------------------------------------------------------
/** The component of a shape (C-nn from its name), or of its slide for the chrome. */
const compOfName = (name: string): string | null => /^(C-\d\d)\b/.exec(name)?.[1] ?? null;
function compOfSlide(s: Slide): string {
  return s.shapes.map((x) => compOfName(x.name)).find((c) => c !== null) ?? 'none';
}
/** A shape name without its running number (attention 1, attention 2 ... one role) and with the C-07 facts as Fn. */
const roleName = (name: string): string => name.replace(/ F\d+ /, ' Fn ').replace(/ \d+$/, ' N');
const PLACEHOLDER_SLIDES = new Set(['C-01', 'C-03', 'C-05', 'C-06']);
const isChrome = (name: string): boolean => name.startsWith('chrome ') || name === 'placeholder logo';
/** Sizes of §2.2 and §3 that tokens.json has no key for (reported; the document's size is used). The C-07 and C-13 sizes
 * below are used only for a role its component does not declare (DECLARED_SIZES). */
const DOC_ONLY: Record<string, number> = { factValue: 11, verdictHeadline: 11.5, verdictSentence: 10.5, attentionDiagnosis: 10, attentionEvidence: 8.5, narrative: 10 };

type RunInfo = { size: number | null; bold: boolean; italic: boolean; colour: string | null; text: string };
/** CR-0035: components whose tables are sized to the page: any half point from the dense minimum to the greatest table size. */
const FITTED = new Set(['C-08', 'C-09', 'C-10', 'C-15', 'C-16', 'C-17', 'C-18', 'C-21', 'C-22', 'C-23']); // CR-0038: the allocation and analytics slides
const FIT_SIZES = sizesDown(FIT.table.max, FIT.table.denseMin);
/** CR-0038: the text of a native chart, sized to its box (fit.ts), or the chart label's own size. */
const CHART_SIZES = [...sizesDown(FIT.chart.max, FIT.chart.min), T.chartLabel!];
/** The size a run's role asks (a number, or the sizes allowed), from the shape's name (§2.2, §3); null: no role known. */
function roleSize(comp: string, name: string, kind: Shape['kind'], r: RunInfo): { role: string; sizes: number[] } | null {
  const n = roleName(name);
  if (r.italic && r.colour === hex('textFootnote')) return { role: 'footnote (italic #6B6B6B run)', sizes: [T.footnote!] };
  if (kind === 'table' && / kpi strip$/.test(n)) return { role: 'KPI strip (kpiValue over kpiLabel, CR-0038)', sizes: [T.kpiValue!, T.kpiLabel!] };
  if (kind === 'table' && FITTED.has(comp)) return { role: 'table sized to the page (tokens.json fit, CR-0035)', sizes: FIT_SIZES };
  if (kind === 'table') return comp === 'C-19' || comp === 'C-20' ? { role: 'table (dense component)', sizes: [T.table!, T.dense!] } : { role: 'table', sizes: [T.table!] };
  if (n === 'chrome title') return { role: 'title', sizes: [T.title!] };
  if (n === 'chrome footnote' || n === 'chrome preview marker' || / notes$/.test(n)) return { role: 'footnote', sizes: [T.footnote!] };
  if (/ kpi \w+ value$/.test(n)) return { role: 'kpiValue', sizes: [T.kpiValue!] };
  if (/ kpi \w+ label$/.test(n) || n === 'C-07 Fn label') return { role: 'kpiLabel', sizes: [T.kpiLabel!] };
  if (n === 'C-07 Fn value') return { role: 'facts strip value (§3, no token)', sizes: [DOC_ONLY.factValue!] };
  if (n === 'C-07 verdict text') return r.bold ? { role: 'verdict label (insightLabel)', sizes: [T.insightLabel!] } : { role: 'verdict sentence (§3, no token)', sizes: [DOC_ONLY.verdictSentence!] };
  if (n === 'C-07 attention N') return r.bold ? { role: 'attention diagnosis (§3, no token)', sizes: [DOC_ONLY.attentionDiagnosis!] } : { role: 'attention evidence (§3, no token)', sizes: [DOC_ONLY.attentionEvidence!] };
  if (/ insight$/.test(n)) return { role: 'insight (insightLabel, insightText)', sizes: [T.insightLabel!, T.insightText!] };
  if (n === 'C-17 legend') return { role: 'legend of the matrix (insightText)', sizes: [T.insightText!] };
  if (/ (label|panel title|section label|heading|panel)$/.test(n)) return { role: 'panelHeading', sizes: [T.panelHeading!] };
  if (n === 'C-01 cover text') return { role: 'cover (coverTitle, coverName, coverDate; CR-0037)', sizes: [T.coverTitle!, T.coverName!, T.coverDate!] };
  if (n === 'C-03 divider title') return { role: 'divider title (dividerTitleLarge, dividerTitle; CR-0037)', sizes: [T.dividerTitleLarge!, T.dividerTitle!] };
  if (n === 'C-06 closing text') return { role: 'closing words (closingText; CR-0037)', sizes: [T.closingText!] };
  if (comp === 'C-13' && / bullets$/.test(n)) return { role: 'narrative observation body (§2.2 Q-44, no token)', sizes: [10, 10.5, 11] };
  if (/ insight text$/.test(n)) return r.bold ? { role: 'insight label (insightLabel)', sizes: [T.insightLabel!] } : { role: 'insight sentence (insightText)', sizes: [T.insightText!] }; // W-187
  if (/ (bullets|empty|placeholder|none)$/.test(n)) return { role: 'body', sizes: [T.body!] };
  return null;
}

/** Every run of a slide with its shape (table cells included). */
function runsOf(s: Slide): Array<{ shape: Shape; run: RunInfo }> {
  const out: Array<{ shape: Shape; run: RunInfo }> = [];
  for (const sh of s.shapes) {
    if (sh.kind === 'table') {
      const t = s.tables.find((x) => x.name === sh.name)!;
      for (const r of t.rows) for (const c of r.cells) for (const x of c.runs) out.push({ shape: sh, run: x });
    } else for (const x of sh.runs) out.push({ shape: sh, run: x });
  }
  return out;
}

const box = (o: { x: number; y: number; w: number; h: number }) => ({ l: o.x, t: o.y, r: o.x + o.w, b: o.y + o.h });
const EPS = 0.05;
function intersects(a: Shape, b: Shape): boolean {
  const p = box(a), q = box(b);
  return Math.min(p.r, q.r) - Math.max(p.l, q.l) > EPS && Math.min(p.b, q.b) - Math.max(p.t, q.t) > EPS;
}
function contains(a: Shape, b: Shape): boolean {
  const p = box(a), q = box(b);
  return q.l >= p.l - EPS && q.t >= p.t - EPS && q.r <= p.r + EPS && q.b <= p.b + EPS;
}
const uniq = (xs: string[]): string[] => [...new Set(xs)].sort();

// ---- EXPECTED GAPS (today's behaviour, asserted exactly; each is listed in the report with the file that would change) ------
// W-109a closed the gaps of sizes, of the two sizes that were not tokens, of C-11's overlap and of the missing text-box
// budgets by DECLARING what the deck already draws (decisions D9 and D10, the Moderator's decisions under the owner's
// delegation of 10 Dec 2026, he can overturn them; no slide changed: the decks' slide parts were compared byte for byte):
//   sizes: C-07 and C-13 declare theirs (C07_SIZES, C13_SIZES: type tokens, C-07 dense); tokens.json gained titleSlideName 54
//     and dividerTitle 40 (C-01, C-03, C-06 read them). The design document's §3 sizes (facts value 11, verdict 11.5 / 10.5,
//     attention 10 / 8.5) and §2.2's "10 to 11 pt" for C-13 are not what is built: D9 keeps what is built.
//   overlap: C-11 declares its cap line over the house bars (C11_LAYOUT.layering, by role).
//   text-box budgets: every content component declares one (*_LAYOUT.textBoxBudget); C-08, C-21, C-22 and C-24 declared
//     theirs before and keep them (D10 REVISED), except C-21, raised from 4 to the 5 it draws (D39, same delegation); the
//     others are pinned at the largest count of these decks.
/** Runs whose size is not their role's (§2.2, §3), as "component | shape role | size -> role sizes". */
const GAP_SIZES: string[] = [];
/** Sizes used that tokens.json does not hold (§2.2: "a size that is not a token ... fails"). */
const GAP_SIZES_NOT_TOKENS: number[] = [];
/** Objects outside the content area on content slides (§1), as "component | shape". */
const GAP_CONTENT_AREA: string[] = [];
/** Pairs of objects that overlap without one containing the other (§8 item 5), as "component | a / b". */
const GAP_OVERLAPS: string[] = [];
/** Pairs of shapes with identical geometry and fill (§8 item 7). */
const GAP_SAME_GEOMETRY: string[] = [];
/** Components drawn today with no declared text-box budget (§8 item 7). */
const GAP_NO_BUDGET: string[] = [];
/**
 * Slides above a declared budget (D10 REVISED keeps the budgets declared before W-109a). C-21 drew 5 against its 4 (the notes
 * box); decision D39 (the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it) raised it to 5.
 */
const GAP_OVER_DECLARED_BUDGET: string[] = [];

// ---- the declarations (W-109a) --------------------------------------------------------------------------------------------
/** Each component's declared sizes (decision D9): keyed by component, roles keyed as roleName gives them. */
const DECLARED_SIZES: Readonly<Record<string, SizeDeclaration>> = { 'C-02': C02_SIZES, 'C-05': C05_SIZES, 'C-07': C07_SIZES, 'C-09': C09_SIZES, 'C-10': C10_SIZES, 'C-13': { ...C13_SIZES, roles: { ...C13_SIZES.roles, ...C13_GLANCE_SIZES.roles } }, 'C-14': C14_SIZES, 'C-20': C20_SIZES, 'C-22': C22_SIZES, 'C-25': C25_SIZES, 'C-12': C12_SIZES, 'C-18': C18_SIZES, 'C-19': C19_SIZES, 'C-44': C44_SIZES, 'C-45': C45_SIZES }; // CR-0020: C-44, C-45 // W-180: C-12; W-175: C-25; C-20b: C-20; W-120: C-02; W-117a: C-09; W-117c: C-10; W-140 (D110): C-22
/** Declared roles these decks do not draw (the family has no positive or "both" observation): each is drawn and checked
 * against its declaration in tests/exports/pptx/deck-declarations.test.ts. Any other declared role must be drawn here. */
const DECLARED_ELSEWHERE: string[] = ['C-02 | C-02 family label', 'C-09 | C-09 mix chart empty', 'C-10 | C-10 mix chart empty', 'C-13 | C-13 both bullets', 'C-44 | C-44 confirm text', 'C-44 | C-44 nothing text']; // CR-0020: C-44's parts unticked by default are drawn in tests/exports/pptx/c44-c45-cio-pages.test.ts; // W-134: the matched funds fire PERF-06, so 'C-13 return bullets' is drawn here; W-117a: C-09's not-drawn note is drawn and checked in tests/exports/pptx/c09-alloc-client.test.ts; W-117c: C-10's in c10-alloc-advisor.test.ts
// W-118a (D44): these decks type no family label, so C-02 draws no label box here; the label at titleSlideName (54 pt) is
// drawn and checked against C02_SIZES in tests/exports/pptx/c02-title.test.ts (cases (a), (b) and the W-118a block).
type Layering = ReadonlyArray<{ readonly under: string; readonly over: readonly string[]; readonly contained: boolean }>;
/** Declared layering by component (§8 item 5). C-08's entries name the chrome too, which every content slide has. */
const DECLARED_LAYERING: Readonly<Record<string, Layering>> = { 'C-01': C01_LAYOUT.layering, 'C-03': C03_LAYOUT.layering, 'C-06': C06_LAYOUT.layering, 'C-08': C08_LAYOUT.layering };
/** Declared text-box budgets (§8 item 7, decision D10). PINNED: the components pinned at this deck set's largest count. */
/**
 * W-134 (D87 (1), the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): C-13's budget in
 * this test is what the component can really draw: 3 chrome boxes (title, footnote, preview marker) + 3 drivers (risk, return,
 * both) x (heading + bullets) + 1 notes box = 10. W-115a2: the app's own constant (C13_LAYOUT.textBoxBudget) now says 10 (it
 * said 5, the family's old largest count; that EXPECTED GAP is closed), and this test reads it.
 */
const C13_TEST_BUDGET = C13_LAYOUT.textBoxBudget;
const BUDGETS: Readonly<Record<string, TextBoxBudget>> = {
  'C-02': C02_LAYOUT.textBoxBudget, 'C-07': C07_LAYOUT.textBoxBudget, 'C-08': C08_LAYOUT.textBoxBudget, 'C-09': ENTITY_LAYOUT.textBoxBudget, 'C-10': ENTITY_LAYOUT.textBoxBudget, 'C-11': C11_LAYOUT.textBoxBudget, 'C-13': C13_TEST_BUDGET, 'C-14': C14_TEXT_BOX_BUDGET,
  'C-15': C15_LAYOUT.textBoxBudget, 'C-16': C16_LAYOUT.textBoxBudget, 'C-17': C17_LAYOUT.textBoxBudget, 'C-21': C21_LAYOUT.textBoxBudget,
  'C-20': C20_LAYOUT.textBoxBudget, 'C-22': C22_LAYOUT.textBoxBudget, 'C-24': C24_LAYOUT.textBoxBudget, // C-20b: C-20
  ...Object.fromEntries(['C-34', 'C-35', 'C-36', 'C-37', 'C-38'].map((c) => [c, C34_LAYOUT.textBoxBudget])), // W-176
  'C-25': C25_LAYOUT.textBoxBudget, // W-175
  'C-12': C12_LAYOUT.textBoxBudget, // W-180
  'C-18': C18_LAYOUT.textBoxBudget, 'C-19': C19_LAYOUT.textBoxBudget, // W-181
  'C-44': C44_LAYOUT.textBoxBudget, 'C-45': C45_LAYOUT.textBoxBudget, // CR-0020
};
// CR-0038: the allocation and analytics slides are one slide each, their budgets small and declared beside their layouts.
const PINNED = ['C-07'];

type InvDeck = { label: string; inv: SlideInventory };
type SizeFaults = { off: string[]; unknown: string[]; dense: string[]; badKeys: string[]; notProduced: string[]; used: Set<number> };
/**
 * Every run against its size: a footnote-styled run and a table cell as roleSize says; a role its component declares
 * against the declaration (the token of its weight, resolved through tokens.json: a key that is not a token is a fault);
 * every other role against roleSize. The dense token (8 pt) on a run that is neither a footnote nor a table cell is
 * allowed only in a component declared dense. A declared role no deck draws is listed.
 */
function sizeFaults(decks: readonly InvDeck[], declared: Readonly<Record<string, SizeDeclaration>>): SizeFaults {
  const f: SizeFaults = { off: [], unknown: [], dense: [], badKeys: [], notProduced: [], used: new Set() };
  const produced = new Set<string>();
  for (const [comp, d] of Object.entries(declared)) {
    for (const [role, v] of Object.entries(d.roles)) for (const k of typeof v === 'string' ? [v] : [v.bold, v.regular]) if (!(k in T)) f.badKeys.push(`${comp} | ${role} | ${k}`);
  }
  for (const d of decks) {
    for (const s of d.inv.slides) {
      for (const { shape, run } of runsOf(s)) {
        const comp = compOfName(shape.name) ?? compOfSlide(s);
        const n = roleName(shape.name);
        assert.notEqual(run.size, null, `${d.label} slide ${s.index} ${shape.name}: a run without a size (it would take 18 pt)`);
        f.used.add(run.size!);
        const r = run as RunInfo;
        const footnoteRun = r.italic && r.colour === hex('textFootnote');
        const decl = shape.kind !== 'table' && !footnoteRun ? declared[comp]?.roles[n] : undefined;
        const weight = r.bold ? ' bold' : '';
        const how = `${run.size} pt${weight}${r.italic ? ' italic' : ''}`;
        let footnote = footnoteRun;
        if (decl !== undefined) {
          produced.add(`${comp} | ${n}`);
          const key = typeof decl === 'string' ? decl : r.bold ? decl.bold : decl.regular;
          const want = T[key];
          if (want === undefined) continue; // listed in badKeys
          if (run.size !== want) f.off.push(`${comp} | ${n} (declared ${key}) | ${how} -> ${want} pt`);
          if (key === 'dense' && !declared[comp]!.dense) f.dense.push(`${comp} | ${n} | ${how}`);
        } else {
          const role = roleSize(comp, shape.name, shape.kind, r);
          if (role === null) { f.unknown.push(`${comp} | ${n}`); continue; }
          footnote ||= /footnote/.test(role.role);
          if (!role.sizes.includes(run.size!)) f.off.push(`${comp} | ${n} (${role.role}) | ${how} -> ${role.sizes.join(' or ')} pt`);
        }
        if (!footnote && shape.kind !== 'table' && run.size === T.dense && !declared[comp]?.dense) f.dense.push(`${comp} | ${n} | ${how}`);
      }
    }
  }
  for (const [comp, d] of Object.entries(declared)) for (const role of Object.keys(d.roles)) if (!produced.has(`${comp} | ${role}`)) f.notProduced.push(`${comp} | ${role}`);
  for (const k of ['off', 'unknown', 'dense', 'badKeys', 'notProduced'] as const) f[k] = uniq(f[k]);
  return f;
}

type BudgetFaults = { over: string[]; without: string[]; max: Record<string, { first: number; continued: number }> };
/** Text boxes per slide against the component's budget. "first": the first slide of each run of a component in a deck
 * (C-08: a slide with its KPI tiles, as before); "continued": the next slides of that run. */
function budgetFaults(decks: readonly InvDeck[], budgets: Readonly<Record<string, TextBoxBudget>>): BudgetFaults {
  const f: BudgetFaults = { over: [], without: [], max: {} };
  for (const d of decks) {
    let prev = '';
    for (const s of d.inv.slides) {
      const comp = compOfSlide(s);
      const first = comp === 'C-08' ? s.shapes.some((x) => / kpi /.test(x.name)) : comp !== prev;
      prev = comp;
      if (PLACEHOLDER_SLIDES.has(comp)) continue;
      const boxes = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
      const m = (f.max[comp] ??= { first: 0, continued: 0 });
      m[first ? 'first' : 'continued'] = Math.max(m[first ? 'first' : 'continued'], boxes);
      const b = budgets[comp];
      if (b === undefined) { f.without.push(comp); continue; }
      const limit = typeof b === 'number' ? b : first ? b.first : b.continued;
      if (boxes > limit) f.over.push(`${comp} | ${first ? 'first' : 'continued'} slide | ${boxes} text boxes, declared ${limit}`);
    }
  }
  f.over = uniq(f.over);
  f.without = uniq(f.without);
  return f;
}

/** A partial overlap of two shapes that a component declares (by role name; not-contained entries only). */
function declaredOverlap(a: string, b: string, layering: Readonly<Record<string, Layering>>): boolean {
  const pair = [roleName(a), roleName(b)];
  return Object.values(layering).some((ls) => ls.some((l) => !l.contained && pair.includes(roleName(l.under)) && l.over.some((o) => pair.includes(roleName(o)) && roleName(o) !== roleName(l.under))));
}

describe('AC-20 the decks under test (Review Only, family scope and one client)', () => {
  test('the components of the full decks and the downloads the picker offers', async () => {
    const [fam, cli] = await RUNS();
    const comps = (d: Deck): string[] => d.inv.slides.map(compOfSlide);
    // W-120: the title slide C-02 right after the cover in both full decks (the section downloads hold no frame).
    // W-117a: the Client Allocation C-09 (the family has two clients) after C-08, over two slides (its table continues).
    // W-117c: the Distributor Allocation C-10 (the family now has two distributors) after C-09, over two slides likewise.
    // CR-0035: the owner's order, with every analyst toggle ticked (runFamily): C-09, C-12, C-20, C-25 and C-35 are off by default.
    assert.deepEqual(comps(fam!.decks[0]!), ['C-01', 'C-02', 'C-03', 'C-07', 'C-08', 'C-09', 'C-18', 'C-10', 'C-11', 'C-12', 'C-12', 'C-45', 'C-24', 'C-19', 'C-19', 'C-19', 'C-20', 'C-44', 'C-13', 'C-13', 'C-14', 'C-03', 'C-21', 'C-21', 'C-15', 'C-16', 'C-17', 'C-35', 'C-03', 'C-22', 'C-22', 'C-22', 'C-22', 'C-25', 'C-05', 'C-06']); // W-187: C-21, each client's holdings in the family deck (two clients); W-176: C-35 (no holding is placed in a tax class, so C-34 and C-36 to C-38 are absent)
    assert.deepEqual(comps(cli!.decks[0]!), ['C-01', 'C-02', 'C-03', 'C-07', 'C-11', 'C-45', 'C-24', 'C-20', 'C-44', 'C-14', 'C-03', 'C-21', 'C-15', 'C-17', 'C-35', 'C-05', 'C-06']); // W-176: C-35 at the client's scope
    assert.deepEqual(fam!.decks.map((d) => d.label.replace('family ', '')), ['full deck', 'section 2 slide', 'section download portfolio-overview', 'section download holdings-performance', 'section download taxation', 'section download annexure']); // CR-0035: the owner's sections
    assert.deepEqual(cli!.decks.map((d) => d.label.replace('client one ', '')), ['full deck', 'section 2 slide', 'section download portfolio-overview', 'section download holdings-performance', 'section download taxation']);
    // NOT TESTABLE YET: the With Rebalancing deck (RB). The plan is Review Only; the RB mode is not built.
    assert.equal(deckPlanOf(deckInputsOf(fam!.run.state)!).manifest.mode, 'RO');
  });
});

describe('AC-20 package: none of the faults that make PowerPoint offer a repair', () => {
  test('every deck and every embedded chart workbook is a well-formed package (each fault by name)', async () => {
    let embedded = 0;
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      assert.deepEqual(faultLines(packageFaults(pkg)), [], d.label);
      for (const e of pkg.parts.filter((p) => /^ppt\/embeddings\/.+\.xlsx$/.test(p))) {
        embedded++;
        assert.deepEqual(faultLines(packageFaults(readPackage(pkg.z.files.get(e)!))), [], `${d.label} ${e}`);
      }
    }
    assert.ok(embedded > 0, 'embedded workbooks were read');
  });

  test('negative controls: each check finds the fault it is named after in a damaged copy', async () => {
    const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ file(n: string, d?: string | null): { async(t: 'string'): Promise<string> } | null; remove(n: string): void; generateAsync(o: { type: 'uint8array' }): Promise<Uint8Array> }> };
    const good = (await RUNS())[0]!.decks[1]!.bytes; // section 2's slide: one slide, two charts
    const damaged = async (edit: (z: Awaited<ReturnType<typeof JSZip.loadAsync>>) => Promise<void>): Promise<string[]> => {
      const z = await JSZip.loadAsync(good);
      await edit(z);
      return faultLines(packageFaults(readPackage(await z.generateAsync({ type: 'uint8array' }))));
    };
    const swap = (from: RegExp, to: string) => async (z: Awaited<ReturnType<typeof JSZip.loadAsync>>, part: string): Promise<void> => {
      z.file(part, (await z.file(part)!.async('string')).replace(from, to));
    };
    const found = (lines: string[], f: (typeof FAULTS)[number]): boolean => lines.some((l) => l.startsWith(`${f}:`));
    assert.ok(found(await damaged(async (z) => z.remove('ppt/charts/chart1.xml')), 'a relationship target is missing'));
    assert.ok(found(await damaged(async (z) => z.remove('ppt/charts/chart1.xml')), 'a content-type override names a missing part'));
    assert.ok(found(await damaged(async (z) => { z.file('ppt/media/stray.bin', 'x'); }), 'a part has no content type'));
    assert.ok(found(await damaged(async (z) => { z.file('ppt/media/stray.png', 'x'); }), 'a part is an orphan (no relationship reaches it)'));
    assert.ok(found(await damaged((z) => swap(/<\/p:sld>$/, '</p:sldx>')(z, 'ppt/slides/slide1.xml')), 'an XML part does not parse'));
    assert.ok(found(await damaged((z) => swap(/<a:t>/, '<q9:t>')(z, 'ppt/slides/slide1.xml')), 'an XML part uses an undeclared namespace prefix'));
    assert.ok(found(await damaged((z) => swap(/<a:t>/, '<a:t>&')(z, 'ppt/slides/slide1.xml')), 'an XML part holds a bare ampersand'));
    assert.ok(found(await damaged((z) => swap(/Id="rId1"/, 'Id="rId2"')(z, 'ppt/slides/_rels/slide1.xml.rels')), 'a relationship id is duplicated in its part'));
    assert.ok(found(await damaged((z) => swap(/<p:sldId id="256"/, '<p:sldId id="12"')(z, 'ppt/presentation.xml')), 'a slide id is duplicated or out of range'));
    assert.ok(found(await damaged((z) => swap(/<p:sldIdLst>.*<\/p:sldIdLst>/, '<p:sldIdLst></p:sldIdLst>')(z, 'ppt/presentation.xml')), 'a slide part is not listed exactly once in the presentation'));
    assert.ok(found(await damaged((z) => swap(/id="2147483649"/, 'id="2147483648"')(z, 'ppt/slideMasters/slideMaster1.xml')), 'a master or layout id is duplicated or out of range'));
    assert.ok(found(await damaged((z) => swap(/<p:cNvPr id="(\d+)"([^>]*)>([\s\S]*?)<p:cNvPr id="\d+"/, '<p:cNvPr id="$1"$2>$3<p:cNvPr id="$1"')(z, 'ppt/slides/slide1.xml')), 'a shape id is duplicated on a slide'));
    assert.ok(found(await damaged((z) => swap(/<Slides>\d+<\/Slides>/, '<Slides>7</Slides>')(z, 'docProps/app.xml')), 'the slide count of the file properties differs'));
    assert.ok(found(await damaged((z) => swap(/relationships\/slideLayout"/, 'relationships/chart"')(z, 'ppt/slides/_rels/slide1.xml.rels')), 'a relationship type does not fit its target'));
    assert.ok(found(await damaged((z) => swap(/Target="\.\.\/slides\/slide1\.xml"/, 'Target="../slides/slide9.xml"')(z, 'ppt/notesSlides/_rels/notesSlide1.xml.rels')), 'a notes slide and its slide do not point at each other'));
    assert.ok(found(await damaged((z) => swap(/<vt:i4>1<\/vt:i4>/, '<vt:i4>2</vt:i4>')(z, 'docProps/app.xml')), 'the heading pairs of the file properties do not add up to its titles of parts'));
    assert.ok(found(await damaged((z) => swap(/<vt:lpstr>Cambria<\/vt:lpstr>/, '<vt:lpstr>Cambria</vt:lpstr><vt:lpstr>Calibri</vt:lpstr>')(z, 'docProps/app.xml')), 'the heading pairs of the file properties do not add up to its titles of parts'));
  });
});

describe('AC-20 charts: native, each with an embedded workbook whose cells equal the chart', () => {
  test('every chart frame is a native chart part with its own embedded workbook; no chart is a picture', async () => {
    const counts: Record<string, number> = {};
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      for (const s of d.inv.slides) {
        for (const c of s.charts) {
          counts[c.name] = (counts[c.name] ?? 0) + 1;
          assert.match(typeOf(pkg, c.part) ?? '', /drawingml\.chart\+xml$/, `${d.label} ${c.name}`);
          assert.ok(c.embedding && /^ppt\/embeddings\/.+\.xlsx$/.test(c.embedding), `${d.label} ${c.name}: an embedded workbook`);
          assert.deepEqual(targets(pkg, c.part, 'package'), [c.embedding], `${d.label} ${c.name}: the chart's one package relationship`);
          assert.equal(typeOf(pkg, c.embedding!), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          assert.ok(c.embeddingParts.includes('xl/workbook.xml'));
        }
        for (const p of s.shapes.filter((x) => x.kind === 'picture')) assert.ok(/logo$/.test(p.name) || p.name === 'C-06 photograph', `${d.label} slide ${s.index}: the picture ${p.name} is a logo, not a chart or table`);
      }
      // no two charts share an embedded workbook
      const embs = d.inv.slides.flatMap((s) => s.charts.map((c) => c.embedding));
      assert.equal(new Set(embs).size, embs.length, d.label);
    }
    // What exists today: the two pies of C-08 (asset class and liquidity), in the family's full deck, its section 2 slide
    // and its portfolio-overview download, and in the client's section 2 slide (section 2 is the family's). Bars on C-11,
    // C-15 and C-16 are drawn as shapes beside native tables: the owner-accepted default for the analytics slides.
    // W-117a: C-09's 100% stacked column chart, in the family's full deck and its portfolio-overview download (family only).
    // W-117c: C-10's chart likewise (the family has two distributors).
    // CR-0038: C-11, C-15, C-16 and C-18 draw native charts too, in place of bars drawn as shapes.
    assert.deepEqual(counts, { 'C-08 asset pie': 4, 'C-08 liquidity pie': 4, 'C-09 mix chart 1': 2, 'C-10 mix chart 1': 2, 'C-11 chart': 4, 'C-15 marketCap chart': 4, 'C-15 sectors chart': 4, 'C-16 ratings chart': 2, 'C-18 chart': 2 });
  });

  test('each chart\'s cached values and categories equal its workbook\'s cells (every series); the asset pie by hand', async () => {
    for (const d of await DECKS()) {
      for (const c of d.inv.slides.flatMap((s) => s.charts)) {
        const cells = d.text.embedded[c.embedding!]!.cells;
        const at = (sheet: string, r: number, col: number): unknown => cells.find((x) => x.at === `${sheet}!R${r}C${col}`)?.v;
        const doc = parseXml(c.xml);
        const sers = all(doc, 'c:ser');
        assert.ok(sers.length >= 1);
        for (const ser of sers) {
          for (const ref of ['c:tx', 'c:cat', 'c:val']) {
            const node = kid(ser, ref);
            if (!node) continue;
            const f = all(node, 'c:f')[0]?.text;
            assert.ok(f, `${d.label} ${c.name} ${ref}: a formula into the workbook`);
            const { sheet, cells: refs } = rangeCells(f!);
            const pts = all(node, 'c:pt').map((p) => kid(p, 'c:v')?.text ?? '');
            assert.equal(pts.length, refs.length, `${d.label} ${c.name} ${ref} ${f}`);
            for (const [i, rc] of refs.entries()) {
              const v = at(sheet, rc.r, rc.c);
              if (ref === 'c:val') assert.ok(Math.abs(Number(v) - Number(pts[i])) < 1e-9, `${d.label} ${c.name} ${f} point ${i}: cell ${String(v)}, cache ${pts[i]}`);
              else assert.equal(String(v), pts[i], `${d.label} ${c.name} ${f} point ${i}`);
            }
          }
        }
      }
    }
    // By hand (header): Equity 5.60 / 7.70, Debt 1.50 / 7.70, Hybrid 0.60 / 7.70 of the family's CMV (W-134: with the three matched funds).
    const fam = (await RUNS())[0]!.decks[0]!;
    const pie = fam.inv.slides.flatMap((s) => s.charts).find((c) => c.name === 'C-08 asset pie')!;
    const byCat = Object.fromEntries(pie.categories.map((k, i) => [k, pie.values[i]!]));
    assert.deepEqual(Object.keys(byCat).sort(), ['Debt', 'Equity', 'Hybrid']);
    assert.ok(Math.abs(byCat.Equity! - (5.6 / 7.7) * 100) < 1e-9 && Math.abs(byCat.Equity! - 72.7273) < 1e-4);
    assert.ok(Math.abs(byCat.Debt! - 19.4805) < 1e-4 && Math.abs(byCat.Hybrid! - 7.7922) < 1e-4);
    const nums = fam.text.embedded[pie.embedding!]!.cells.filter((x) => typeof x.v === 'number').map((x) => x.v as number).sort((a, b) => b - a);
    assert.deepEqual(nums.map((v) => Math.round(v * 1e4) / 1e4), [72.7273, 19.4805, 7.7922]);
    // W-117a, C-09 by hand (W-134: with the three matched funds): One 2.50 + 1.80 + 0.40 + 0.20 Equity, 0.60 Hybrid (5.50 Cr);
    // Two 1.20 + 0.30 Debt, 0.70 Equity (2.20 Cr). Each client's mix of ITS market value: One Equity 4.90 / 5.50 =
    // 89.0909%, Hybrid 10.9091%; Two Equity 0.70 / 2.20 = 31.8182%, Debt 68.1818%. Series in ASSET_ORDER (Equity, Debt, Hybrid); the labels two decimals (CR-0038), none on a segment lower than its text (Hybrid: the table above gives it).
    const bar = fam.inv.slides.flatMap((s) => s.charts).find((c) => c.name === 'C-09 mix chart 1')!;
    const x = chartDetail(bar.xml);
    assert.deepEqual(x.series.map((sr) => sr.name), ['Equity', 'Debt', 'Hybrid']);
    assert.deepEqual(x.series[0]!.categories, [ONE, TWO]);
    assert.deepEqual(x.series.map((sr) => sr.values.map((v) => Math.round(v * 1e4) / 1e4)), [[89.0909, 31.8182], [0, 68.1818], [10.9091, 0]]);
    assert.deepEqual(x.series.map((sr) => sr.labels.map((l) => (l.deleted ? null : l.text))), [['89.09%', '31.82%'], [null, '68.18%'], [null, null]]);
    // W-117c, C-10 by hand (W-134: with the three matched funds): AQZ Adviser 2.50 + 1.80 + 0.40 + 0.20 Equity (4.90), 1.20 +
    // 0.30 Debt (1.50), 0.60 Hybrid (7.00 Cr); AQZ Adviser Two 0.70 Equity (0.70 Cr); family 7.70. Mix of each distributor's
    // own market value: Adviser Equity 4.90 / 7.00 = 70.0000%, Debt 1.50 / 7.00 = 21.4286%, Hybrid 0.60 / 7.00 = 8.5714%;
    // Adviser Two Equity 100%.
    const bar10 = fam.inv.slides.flatMap((s) => s.charts).find((c) => c.name === 'C-10 mix chart 1')!;
    const x10 = chartDetail(bar10.xml);
    assert.deepEqual(x10.series.map((sr) => sr.name), ['Equity', 'Debt', 'Hybrid']);
    assert.deepEqual(x10.series[0]!.categories, [ADV, ADV2]);
    assert.deepEqual(x10.series.map((sr) => sr.values.map((v) => Math.round(v * 1e4) / 1e4)), [[70, 100], [21.4286, 0], [8.5714, 0]]);
    assert.deepEqual(x10.series.map((sr) => sr.labels.map((l) => (l.deleted ? null : l.text))), [['70.00%', '100.00%'], ['21.43%', null], [null, null]]);
  });

  test('legend colours by category name (§2.1, §2.4) and the slice outlines', async () => {
    for (const d of await DECKS()) {
      for (const c of d.inv.slides.flatMap((s) => s.charts)) {
        if (c.type === 'barChart' && !/ mix chart \d+$/.test(c.name)) {
          // CR-0038: one series, its bars gold, a breach (a house above the cap) red; no legend.
          assert.ok(c.pointColours.every((x) => x === hex('gold') || x === hex('negative')), `${d.label} ${c.name}`);
          assert.deepEqual([orderFaults(c.xml), c.legend, c.gridlines], [[], null, false], `${d.label} ${c.name}`);
          continue;
        }
        if (c.type === 'doughnutChart') { assert.ok(c.pointColours.every((x) => x !== null) && c.legend !== null, c.name); continue; }
        if (c.type === 'barChart') {
          // A 100% stacked column chart (W-117a0, stacked-bar.ts): one series per category name, its colour that name's
          // token on every series; the schema's element order; labels checked in the sizes test.
          const x = chartDetail(c.xml);
          assert.deepEqual(x.series.map((s) => s.colour), x.series.map((s) => hex(TOKENS.category[s.name]!)), `${d.label} ${c.name}`);
          assert.deepEqual(orderFaults(c.xml), [], `${d.label} ${c.name}`);
          assert.deepEqual([x.bar?.grouping, x.bar?.overlap, c.gridlines], ['percentStacked', 100, false], `${d.label} ${c.name}`);
          assert.ok(CHART_SIZES.includes(c.legend!.size!), `${c.legend!.size}`);
          assert.equal(c.legend?.font, FACE);
          continue;
        }
        const map = c.name === 'C-08 liquidity pie' ? TOKENS.liquidity : TOKENS.category;
        assert.deepEqual(c.pointColours, c.categories.map((k) => hex(map[k]!)), `${d.label} ${c.name}`);
        if (c.categories.length === 1) assert.deepEqual([c.seriesLine, ...c.pointLines], [null, null], `${d.label} ${c.name}: one slice, no outline`);
        else for (const l of [c.seriesLine, ...c.pointLines]) assert.deepEqual(l, { width: 0.75, colour: hex('white') }, `${d.label} ${c.name}`);
        assert.equal(c.legend, null, 'CR-0038: a pie\'s labels name every slice');
      }
    }
  });
});

describe('AC-20 tables and pictures', () => {
  test('every data table is a native table (a:tbl); none is a picture or a grid of loose text boxes', async () => {
    const names = new Set<string>();
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        for (const sh of s.shapes) {
          if (/ (table|matrix|kpi strip)$/.test(sh.name)) assert.equal(sh.kind, 'table', `${d.label} slide ${s.index} ${sh.name}`);
          if (sh.kind === 'table') names.add(roleName(sh.name));
        }
        // A grid: three or more rows of three or more text boxes sharing their left edges. The KPI tiles and the C-07 facts
        // strip are building blocks of §3 (a value and a label per tile), not tables, and are left out by name.
        const loose = s.shapes.filter((x) => x.kind === 'shape' && x.text.trim() !== '' && !/ (kpi \w+|F\d+) (value|label)$/.test(x.name) && !isChrome(x.name));
        const rows = new Map<number, Set<number>>();
        for (const x of loose) { const k = Math.round(x.y); if (!rows.has(k)) rows.set(k, new Set()); rows.get(k)!.add(Math.round(x.x)); }
        const wide = [...rows.values()].filter((xs) => xs.size >= 3);
        const shared = wide.length >= 3 ? [...wide[0]!].filter((x) => wide.every((r) => r.has(x))) : [];
        assert.ok(shared.length < 3, `${d.label} slide ${s.index}: a grid of loose text boxes`);
      }
    }
    // CR-0036 (item 6): no line of these books is behind its benchmark, so C-24 draws its laggards sentence and no table
    assert.deepEqual(uniq([...names]), ['C-08 kpi strip', 'C-08 table', 'C-09 table', 'C-10 table', 'C-12 table', 'C-15 companies table', 'C-15 kpi strip',
      'C-16 issuers table', 'C-16 kpi strip', 'C-17 matrix', 'C-18 kpi strip', 'C-18 table', 'C-19 table', 'C-20 table', 'C-21 table', 'C-22 table', 'C-24 contributors table', 'C-25 table', 'C-35 asset table', 'C-35 grand table', 'C-35 product table', 'C-45 categories table', 'C-45 companies table', 'C-45 funds table', 'C-45 pairs table']); // W-176; CR-0020: C-45
    // W-133 (D84 (b)): a C-22 slide draws a table only when its bucket has a fund to show. W-134: the family now holds matched
    // funds, so its Equity MF and Debt MF slides draw one (its Hybrid MF and PMS slides, with no matched fund, draw none).
    const c22Tables = (d: Deck): number => d.inv.slides.flatMap((s) => s.shapes).filter((x) => x.kind === 'table' && roleName(x.name) === 'C-22 table').length;
    const decks = await DECKS();
    assert.deepEqual(decks.filter((d) => c22Tables(d) > 0).map((d) => d.label), ['family full deck', 'family section download annexure', 'one fund section download annexure']);
    for (const d of [decks[0]!, decks.find((x) => x.label === 'family section download annexure')!]) {
      const c22 = d.inv.slides.filter((s) => compOfSlide(s) === 'C-22');
      assert.deepEqual(c22.map((s) => [/^[A-Za-z]+/.exec(s.shapes.find((x) => x.name === 'C-22 section label')!.text)![0], s.tables.length]), [['Equity', 1], ['Hybrid', 0], ['Debt', 1], ['PMS', 0]], d.label);
    }
  });

  test('W-134: the family\'s three matched funds are really matched: returns and benchmark rows drawn, a return driver on C-13, and the same figures as a one-fund deck', async () => {
    const [fam, , one] = await RUNS();
    const deck = fam!.decks[0]!;
    const c22 = deck.inv.slides.filter((s) => compOfSlide(s) === 'C-22');
    const tableOf = (bucket: string): string[][] => {
      const sl = c22.find((s) => s.shapes.find((x) => x.name === 'C-22 section label')!.text.startsWith(bucket))!;
      assert.equal(sl.tables.length, 1, `${bucket}: one C-22 table`);
      return sl.tables[0]!.rows.map((r) => r.cells.map((c) => c.runs.map((u) => u.text).join('')));
    };
    const eq = tableOf('Equity MF'), debt = tableOf('Debt MF');
    for (const [rows, name] of [[eq, MATCHED_FLEXI], [eq, MATCHED_INDEX], [debt, MATCHED_LIQUID]] as const) {
      assert.equal(rows.filter((r) => r[0] === name).length, 1, `${name}: a row of its table`);
    }
    // each bucket's table holds a benchmark row beneath a group row, and no matched name is in a "not matched" note
    assert.ok(eq.length >= 5 && debt.length >= 3);
    for (const s of c22) for (const n of [MATCHED_FLEXI, MATCHED_INDEX, MATCHED_LIQUID]) assert.ok(!s.shapes.find((x) => x.name === 'chrome footnote')!.text.includes(n), `${n} is not named in a footnote`);
    // the same fund through the same engine gives the same printed figures in the one-fund deck
    const solo = one!.decks[0]!.inv.slides.find((s) => compOfSlide(s) === 'C-22')!.tables[0]!.rows.map((r) => r.cells.map((c) => c.runs.map((u) => u.text).join('')));
    assert.deepEqual(debt.find((r) => r[0] === MATCHED_LIQUID), solo.find((r) => r[0] === MATCHED_LIQUID));
    // C-24 lists matched funds beside the others; C-13 draws the return driver beside the risk driver
    const names = deck.inv.slides.filter((s) => compOfSlide(s) === 'C-24').flatMap((s) => s.tables.flatMap((t) => t.rows.map((r) => r.cells[0]!.runs.map((u) => u.text).join(''))));
    // CR-0036 (item 6): the laggards are the lines behind their benchmark, and none is here, so the slide holds the five
    // contributors and says so (before, the lines with the smallest contribution filled the second table)
    assert.equal(names.length, 6, 'the head and five contributors');
    assert.ok(deck.inv.slides.filter((s) => compOfSlide(s) === 'C-24').some((s) => s.shapes.some((x) => x.name === 'C-24 laggards empty' && x.text === 'Laggards: No line is behind its benchmark.')));
    const c13 = deck.inv.slides.find((s) => compOfSlide(s) === 'C-13' && s.shapes.some((x) => x.name === 'C-13 risk bullets'))!; // W-185: after the glance page
    assert.deepEqual(['C-13 risk bullets', 'C-13 return bullets'].map((n) => c13.shapes.some((x) => x.name === n)), [true, true]);
    assert.ok(!c13.shapes.some((x) => x.name === 'C-13 both bullets'));
  });

  test('pictures: only the supplied logo and the closing slide\'s photograph (D207); every image part and what references it', async () => {
    const logos = pageLogos();
    const logoBytes = [...logos.flatMap((l) => [l.dataUri, ...(l.darkUri ? [l.darkUri] : [])]), closingPicture.dataUri].map((u) => Buffer.from(u.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
    const referers = new Set<string>();
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      const media = pkg.parts.filter((p) => /^ppt\/media\//.test(p));
      for (const m of media) {
        const from = [...pkg.rels].filter(([, rs]) => rs.some((r) => r.part === m)).map(([src]) => src);
        assert.equal(from.length, 1, `${d.label} ${m}: one referer`);
        assert.ok(logoBytes.some((b) => Buffer.compare(b, Buffer.from(pkg.z.files.get(m)!)) === 0), `${d.label} ${m} is the supplied logo or the photograph, byte for byte`);
        // CR-0022: the logo is an object of a slide layout, the photograph of its slide
        const isPhoto = Buffer.compare(Buffer.from(closingPicture.dataUri.replace(/^data:image\/\w+;base64,/, ''), 'base64'), Buffer.from(pkg.z.files.get(m)!)) === 0;
        assert.match(from[0]!, isPhoto ? /^ppt\/slides\/slide\d+\.xml$/ : /^ppt\/slideLayouts\/slideLayout\d+\.xml$/, `${d.label} ${m}`);
      }
      const pics = d.inv.slides.flatMap((s) => s.shapes.filter((x) => x.kind === 'picture').map((x) => `${compOfSlide(s)} ${x.name}`));
      for (const p of pics) referers.add(p);
      // a layout's picture is seen on every slide of the layout and written once
      const own = d.inv.slides.flatMap((s) => s.shapes.filter((x) => x.kind === 'picture' && x.layer !== 'layout'));
      const layoutPics = new Map(d.inv.slides.map((s) => [s.layout.part, s.shapes.filter((x) => x.kind === 'picture' && x.layer === 'layout').length]));
      assert.equal(own.length + [...layoutPics.values()].reduce((t, n) => t + n, 0), media.length, `${d.label}: one image part per picture`);
      assert.ok(own.every((x) => !/logo/.test(x.name)), `${d.label}: no logo on a slide of its own`);
      assert.deepEqual(d.inv.backgroundPictures, [], `${d.label}: no background picture on a master or layout`);
      for (const s of d.inv.slides) assert.ok(![...s.xml.matchAll(/<p:bg>[\s\S]*?<\/p:bg>/g)].some((m) => m[0].includes('<a:blip')), `${d.label} slide ${s.index}: no background picture`);
    }
    // The cover (C-01) draws its artwork as native shapes; its one picture is the logo, in the form for a white ground (CR-0037).
    assert.deepEqual(uniq([...referers]), ['C-01 placeholder logo', 'C-02 placeholder logo', 'C-03 placeholder logo', 'C-05 chrome logo', 'C-06 C-06 photograph', 'C-06 placeholder logo', 'C-07 chrome logo', 'C-08 chrome logo', 'C-09 chrome logo', 'C-10 chrome logo', 'C-11 chrome logo', 'C-12 chrome logo', 'C-13 chrome logo', 'C-14 chrome logo',
      'C-15 chrome logo', 'C-16 chrome logo', 'C-17 chrome logo', 'C-18 chrome logo', 'C-19 chrome logo', 'C-20 chrome logo', 'C-21 chrome logo', 'C-22 chrome logo', 'C-24 chrome logo', 'C-25 chrome logo', 'C-35 chrome logo', 'C-44 chrome logo', 'C-45 chrome logo']); // W-176; CR-0020
  });
});

describe('AC-20 fonts and sizes', () => {
  test('fonts: every typeface on the slides and in the charts is Cambria (latin, east-asian, complex script); no run falls back', async () => {
    const templates = new Set<string>();
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      for (const p of pkg.parts.filter((n) => /^ppt\/(slides\/slide|charts\/chart)\d+\.xml$/.test(n))) {
        const faces = [...pkg.text(p).matchAll(/<a:(latin|ea|cs|sym) typeface="([^"]*)"/g)].map((m) => `${m[1]} ${m[2]}`);
        assert.deepEqual(uniq(faces), /slides/.test(p) ? [`cs ${FACE}`, `ea ${FACE}`, `latin ${FACE}`] : [`latin ${FACE}`], `${d.label} ${p}`);
      }
      for (const s of d.inv.slides) for (const { shape, run } of runsOf(s)) assert.equal((run as { font?: string | null }).font, FACE, `${d.label} slide ${s.index} ${shape.name}: the run names its typeface`);
      for (const s of d.inv.slides) {
        // a run with a latin face also names the east-asian and complex-script faces
        const rPr = [...s.xml.matchAll(/<a:rPr\b[^>]*>([\s\S]*?)<\/a:rPr>/g)].map((m) => m[1]!).filter((x) => x.includes('<a:latin'));
        for (const x of rPr) assert.ok(x.includes(`<a:ea typeface="${FACE}"`) && x.includes(`<a:cs typeface="${FACE}"`), `${d.label} slide ${s.index}`);
      }
      assert.deepEqual(d.inv.themeFonts, { major: FACE, minor: FACE }, `${d.label}: the theme fonts (notes and hand-typed text fall back to them)`);
      // The file properties (W-109a; was an EXPECTED GAP: PptxGenJS listed Arial and Calibri): docProps/app.xml names Cambria
      // as the one font used (postprocess.ts appFontsUsed); the heading pairs still add up (packageFaults checks it).
      const app = pkg.text('docProps/app.xml');
      assert.equal(/<vt:lpstr>Fonts Used<\/vt:lpstr><\/vt:variant>\s*<vt:variant><vt:i4>(\d+)<\/vt:i4>/.exec(app)?.[1], '1', `${d.label}: one font used`);
      assert.match(app, new RegExp(`<TitlesOfParts>\\s*<vt:vector size="\\d+" baseType="lpstr">\\s*<vt:lpstr>${FACE}</vt:lpstr>\\s*<vt:lpstr>Office Theme</vt:lpstr>`), d.label);
      assert.doesNotMatch(app, /Arial|Calibri/, d.label);
      // The part holds no family, client or adviser label: every deck's app.xml is one template but for its slide counts.
      for (const x of [ONE, TWO, ADV, 'AQZ']) assert.ok(!app.includes(x), `${d.label}: app.xml names ${x}`);
      templates.add(app.replace(/(<vt:lpstr>Slide \d+<\/vt:lpstr>)+/, () => '<SLIDES/>').replace(/\d+/g, () => '#'));
    }
    assert.equal(templates.size, 1, 'one app.xml template');
    assert.ok([...templates][0]!.includes('<Company>Centricity</Company>'));
  });

  test('sizes: every run at its role\'s size (§2.2, §3), or at its component\'s declared size (D9); the sizes used against tokens.json', async () => {
    const f = sizeFaults(await DECKS(), DECLARED_SIZES);
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        for (const c of s.charts) {
          // CR-0038: a chart's text is sized to its box.
          const say = (size: number | null, what: string): void => { f.used.add(size!); assert.ok(CHART_SIZES.includes(size!), `${d.label} ${c.name} ${what}: ${size}`); };
          if (c.legend) say(c.legend.size, 'legend');
          for (const l of c.labels.filter((x) => !x.deleted)) { say(l.size, 'label'); assert.equal(l.font, FACE); }
          // Every series (a bar chart has one per category name; W-117a0): every label written.
          const x = chartDetail(c.xml);
          for (const sr of x.series) for (const l of sr.labels.filter((y) => !y.deleted)) { say(l.size, sr.name); assert.equal(l.font, FACE); }
          // W-117a (review V-122 follow-up F1): the axis tick labels too.
          for (const a of [x.catAxis, x.valAxis]) if (a) { say(a.size, 'axis'); assert.equal(a.font, FACE, `${d.label} ${c.name} axis`); }
        }
      }
    }
    assert.deepEqual(f.unknown, [], 'every shape that holds text has a role');
    assert.deepEqual(f.badKeys, [], 'every declared size is a key of tokens.json "type"');
    assert.deepEqual(f.off, GAP_SIZES, 'runs not at their role\'s or their declared size (W-109a: was 8 lines, EXPECTED GAP)');
    assert.deepEqual(f.dense, [], 'the dense size only in a component declared dense');
    assert.deepEqual(f.notProduced, DECLARED_ELSEWHERE, 'every declared role is drawn by these decks or by deck-declarations.test.ts');
    const tokenSizes = new Set([...Object.values(T), ...FIT_SIZES, ...CHART_SIZES]);
    assert.deepEqual([...f.used].filter((x) => !tokenSizes.has(x)).sort((a, b) => a - b), GAP_SIZES_NOT_TOKENS, 'sizes that are not tokens (W-109a: was 40 and 54, EXPECTED GAP)');
    // Known answers (D9): C-07 is dense; the declared roles resolve to the sizes built.
    assert.equal(C07_SIZES.dense, true);
    assert.deepEqual([T.kpiValue, T.dense, T.insightLabel, T.insightText, T.body, T.titleSlideName, T.dividerTitle, T.titleSlideReport], [13.5, 8, 8.5, 9.5, 9, 54, 40, 28]);
    assert.deepEqual([T.dividerTitleLarge, T.coverTitle, T.coverName, T.coverDate, T.closingText], [53, 44, 28, 16, 70], 'CR-0037: the client deck\'s measured sizes');
    // W-120: C-02 declares its three roles; the family label at titleSlideName, the report name and the date at titleSlideReport.
    assert.deepEqual(C02_SIZES.roles, { 'C-02 report name': 'titleSlideReport', 'C-02 family label': 'titleSlideName', 'C-02 date': 'titleSlideReport' });
  });

  test('sizes, negative controls: a doctored deck or declaration fails the check', async () => {
    const deck = (await DECKS())[0]!; // the family's full deck: C-07 and C-13
    const doctor = (pick: (sh: Shape, r: Shape['runs'][number]) => boolean, size: number): InvDeck => {
      const inv = structuredClone(deck.inv);
      const hit = inv.slides.flatMap((s) => s.shapes.flatMap((sh) => sh.runs.map((r) => ({ sh, r })))).find(({ sh, r }) => pick(sh, r));
      assert.ok(hit, 'a run to doctor');
      hit!.r.size = size;
      return { label: 'doctored', inv };
    };
    assert.deepEqual(sizeFaults([deck], DECLARED_SIZES).off, []);
    const plain = (r: Shape['runs'][number]) => !r.italic && !r.bold;
    assert.deepEqual(sizeFaults([doctor((sh, r) => roleName(sh.name) === 'C-07 attention N' && plain(r), 9)], DECLARED_SIZES).off, ['C-07 | C-07 attention N (declared dense) | 9 pt -> 8 pt']);
    assert.deepEqual(sizeFaults([doctor((sh) => sh.name === 'C-13 risk bullets', 10)], DECLARED_SIZES).off.filter((x) => x.startsWith('C-13')), ['C-13 | C-13 risk bullets (declared body) | 10 pt -> 9 pt']);
    const nope = { ...DECLARED_SIZES, 'C-13': { dense: false, roles: { ...C13_SIZES.roles, 'C-13 risk bullets': 'nope' } } } as unknown as Record<string, SizeDeclaration>;
    assert.deepEqual(sizeFaults([deck], nope).badKeys, ['C-13 | C-13 risk bullets | nope']);
    const notDense = { ...DECLARED_SIZES, 'C-07': { ...C07_SIZES, dense: false } } as unknown as Record<string, SizeDeclaration>;
    assert.ok(sizeFaults([deck], notDense).dense.some((x) => x.startsWith('C-07 | C-07 attention N')), 'dense runs in a component not declared dense');
    const ghost = { ...DECLARED_SIZES, 'C-07': { ...C07_SIZES, roles: { ...C07_SIZES.roles, 'C-07 ghost N': 'body' } } } as unknown as Record<string, SizeDeclaration>;
    assert.ok(sizeFaults([deck], ghost).notProduced.includes('C-07 | C-07 ghost N'), 'a declared role no deck draws');
    // Without its declaration, a C-07 role falls back to roleSize (the design document's §3 size) and fails as before W-109a.
    assert.ok(sizeFaults([deck], { 'C-13': C13_SIZES }).off.some((x) => x.startsWith('C-07 | C-07 attention N (attention evidence')));
  });
});

describe('AC-20 geometry: the slide, the content area, overlaps, placeholders', () => {
  test('every object lies on the slide; on content slides every object but the chrome lies in the content area (x 13 to 947, y 70 to 495)', async () => {
    const out: string[] = [];
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        const comp = compOfSlide(s);
        for (const sh of s.shapes) {
          const b = box(sh);
          // CR-0037: the cover's three circles run off the upper left, as the client deck's own; nothing else may
          if (comp === 'C-01' && /^C-01 (gold|tan|white) circle$/.test(sh.name)) { assert.ok(b.r > 0 && b.b > 0 && b.r <= 960 && b.b <= 540); continue; }
          assert.ok(b.l >= -EPS && b.t >= -EPS && b.r <= 960 + EPS && b.b <= 540 + EPS, `${d.label} slide ${s.index} ${sh.name} (${sh.x}, ${sh.y}, ${sh.w} x ${sh.h}) runs off the slide`);
          if (PLACEHOLDER_SLIDES.has(comp) || comp === 'C-02' || isChrome(sh.name)) continue;
          if (b.l < 13 - EPS || b.r > 947 + EPS || b.t < 70 - EPS || b.b > 495 + EPS) out.push(`${comp} | ${roleName(sh.name)}`);
        }
      }
    }
    assert.deepEqual(uniq(out), GAP_CONTENT_AREA, 'EXPECTED GAP: objects outside the content area');
  });

  test('no two data tables overlap; overlapping objects are only the layering (one inside the other)', async () => {
    const partial: string[] = [];
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        const comp = compOfSlide(s);
        const tables = s.shapes.filter((x) => x.kind === 'table');
        for (const [i, a] of tables.entries()) for (const b of tables.slice(i + 1)) assert.ok(!intersects(a, b), `${d.label} slide ${s.index}: ${a.name} overlaps ${b.name}`);
        for (const [i, a] of s.shapes.entries()) {
          for (const b of s.shapes.slice(i + 1)) {
            if (!intersects(a, b) || contains(a, b) || contains(b, a)) continue;
            // Declared layering that is not containment, by role name: C-08's gold rule along the lower edge of the header bar
            // (chrome, every content slide). CR-0038: C-11's bars and cap line are one native chart now.
            if (declaredOverlap(a.name, b.name, DECLARED_LAYERING)) continue;
            partial.push(`${comp} | ${roleName(a.name)} / ${roleName(b.name)}`);
          }
        }
      }
    }
    assert.deepEqual(uniq(partial), GAP_OVERLAPS, 'objects that overlap without declared layering (W-109a: was C-11, EXPECTED GAP)');
    // Negative control: a layering nobody declares is no declared overlap.
    assert.ok(!declaredOverlap('C-11 panel', 'C-11 insight', DECLARED_LAYERING));
    assert.ok(declaredOverlap('chrome header bar', 'chrome header rule', DECLARED_LAYERING), 'C-08\'s declaration still read by full name');
  });

  test('no placeholder on a slide, no "Click to add" text, no notes page without its slide, no empty or zero-size text box', async () => {
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      for (const s of d.inv.slides) {
        assert.ok(!/<p:ph\b/.test(s.xml), `${d.label} slide ${s.index}: a placeholder`);
        for (const sh of s.shapes) {
          assert.ok(sh.w > 0 && sh.h > 0, `${d.label} slide ${s.index} ${sh.name}: zero size`);
          if (sh.name === 'C-03 logo plate') { assert.equal(sh.layer, 'layout'); continue; } // the layout's rounded box behind the logo: a layout has no other rounded shape
          if (sh.hasText) assert.notEqual(sh.text.trim(), '', `${d.label} slide ${s.index} ${sh.name}: an empty text box`);
        }
      }
      for (const p of pkg.parts.filter((n) => /\.xml$/.test(n))) assert.ok(!/Click to add/i.test(pkg.text(p)), `${d.label} ${p}: "Click to add"`);
      const notes = pkg.parts.filter((n) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n));
      assert.equal(notes.length, d.inv.slides.length, `${d.label}: one notes page per slide, none left over`);
    }
  });
});

describe('AC-20 no unintended watermark; the preview marker', () => {
  test('no rotated or semi-transparent text, no full-slide shape, no background picture; the marker once on every slide, in the footer band', async () => {
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        for (const sh of s.shapes) {
          if (sh.runs.length) assert.equal(sh.rot, 0, `${d.label} slide ${s.index} ${sh.name}: rotated text`);
          for (const r of sh.runs) assert.equal(r.alpha, null, `${d.label} slide ${s.index} ${sh.name}: semi-transparent text`);
          if (sh.hasText) assert.equal(sh.fillAlpha, null, `${d.label} slide ${s.index} ${sh.name}: a semi-transparent text box`);
          assert.ok(!(sh.w >= 960 - EPS && sh.h >= 540 - EPS), `${d.label} slide ${s.index} ${sh.name}: a full-slide shape`);
        }
        const markers = s.shapes.filter((x) => x.text === DECK_PREVIEW_MARKER);
        assert.deepEqual(markers.map((x) => x.name), ['chrome preview marker'], `${d.label} slide ${s.index}`);
        assert.equal(s.xml.split(DECK_PREVIEW_MARKER).length - 1, 1, `${d.label} slide ${s.index}: the marker's text once`);
        const m = markers[0]!;
        assert.deepEqual([m.x, m.y, m.w, m.h], [13, 520.6, 931, 19.4]);
        assert.ok(m.runs.every((r) => r.italic && r.size === T.footnote && r.colour === hex('white')));
      }
    }
    assert.equal(DECK_PREVIEW_MARKER, 'Preview build, not for client use');
    // NOT TESTABLE YET: "present only on preview builds". The page makes preview decks only (buildScreenDeck refuses a release
    // deck until the approved disclaimer, Q-07, is supplied), so no deck without the marker can be made through the app.
  });
});

describe('AC-20 no excessive text boxes or redundant shapes', () => {
  test('every content component\'s declared text-box budget (D10); the pinned budgets equal the largest count', async () => {
    const decks = await DECKS();
    const f = budgetFaults(decks, BUDGETS);
    assert.deepEqual(f.without, GAP_NO_BUDGET, 'components with no declared text-box budget (W-109a: was nine, EXPECTED GAP)');
    assert.deepEqual(f.over, GAP_OVER_DECLARED_BUDGET, 'EXPECTED GAP: slides above a budget declared before W-109a');
    // The pinned budgets cannot slacken silently: each equals the largest count of these decks (W-109a's measured table).
    for (const c of PINNED) {
      const b = BUDGETS[c]!;
      const m = f.max[c]!;
      if (typeof b === 'number') assert.equal(b, Math.max(m.first, m.continued), c);
      else assert.deepEqual([b.first, b.continued], [m.first, m.continued], c);
    }
    // CR-0038: at most six text boxes on C-15 (two headings and the insight), four on C-11, C-16, C-17 and C-18
    assert.deepEqual(Object.fromEntries(PINNED.map((c) => [c, BUDGETS[c]])), { 'C-07': 34 });
    assert.deepEqual(['C-11', 'C-15', 'C-16', 'C-17', 'C-18'].map((c) => BUDGETS[c]), [4, C15_LAYOUT.textBoxBudget, 4, 4, 4]);
    // W-120: C-02 declares 4 (report name, family label, date, preview marker). W-118a (D44, the Moderator's decision under
    // the owner's delegation of 10 Dec 2026, he can overturn it): these decks type no family label, so the default word
    // "Family" draws no label box and their title slides draw 3 (the family deck: report name, date, marker; the client
    // deck: report name, the date box holding the scope line and the date, marker). The 4-box case is pinned in c02-title.
    assert.equal(BUDGETS['C-02'], 4);
    assert.deepEqual(f.max['C-02'], { first: 3, continued: 0 });
    // D39: C-21's budget follows what it draws (title, footnote, preview marker, section label, notes box).
    assert.equal(BUDGETS['C-21'], 5);
    // CR-0036 (item 8): the total rows need no note in these books, so their slides draw 4; the budget stays what it can draw
    assert.equal(f.max['C-21']!.first, 4);
    // W-134 (D87 (1)): C-13's budget is what the component can draw. A slide with the risk, return and both drivers (the
    // fullest the engine composes) counts 9 boxes (3 chrome + 3 x heading and bullets), a notes box makes 10; the matched
    // funds' slide (risk and return) counts fewer, so the budget holds for both; the app's constant still says 5 (EXPECTED GAP).
    assert.equal(BUDGETS['C-13'], 10);
    assert.ok(f.max['C-13']!.first > 5 && f.max['C-13']!.first <= 10, 'the family deck now draws the return driver beside the risk driver');
    const vm = vmOf(composition([{ ruleId: 'CON-01' }, { ruleId: 'PERF-06', driver: 'return' }, { ruleId: 'REB-01', driver: 'both' }]));
    const full = await deckOf2((pptx) => renderC13(pptx, vm, { logo: null, measure: cambria, previewMarker: DECK_PREVIEW_MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' }));
    assert.equal(full.inv.slides[0]!.shapes.filter((x) => x.hasText && x.text.trim() !== '').length, 9, 'risk + return + both: 3 chrome + 3 x (heading, bullets)');
    // W-115a2 (D87 (1)): was `assert.equal(C13_LAYOUT.textBoxBudget, 5, 'EXPECTED GAP ...')`; the app constant now says 10.
    assert.equal(C13_LAYOUT.textBoxBudget, 10, 'the app constant is what C-13 can draw (D87 (1))');
    // W-115a2: C-22's budget by page. A page WITH a table draws title, footnote, preview marker and section label (4); a page
    // with NO table adds the notes box (5, D107). Each C-22 page is checked against its own kind, so a table page carrying a
    // fifth text box fails although the component's single budget (5) would let it pass; the largest of each kind is pinned.
    assert.deepEqual(C22_LAYOUT.textBoxes, { table: 4, noTable: 5 });
    assert.equal(C22_LAYOUT.textBoxBudget, Math.max(C22_LAYOUT.textBoxes.table, C22_LAYOUT.textBoxes.noTable));
    const c22Max = { table: 0, noTable: 0 };
    const c22Over = (ds: readonly InvDeck[]): string[] => {
      const out: string[] = [];
      for (const d of ds) for (const s of d.inv.slides) {
        if (compOfSlide(s) !== 'C-22') continue;
        const kind = s.shapes.some((x) => x.kind === 'table') ? 'table' : 'noTable';
        const n = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
        if (ds === decks) c22Max[kind] = Math.max(c22Max[kind], n);
        if (n > C22_LAYOUT.textBoxes[kind]) out.push(`${d.label} slide ${s.index} | ${kind} | ${n} text boxes, declared ${C22_LAYOUT.textBoxes[kind]}`);
      }
      return out;
    };
    assert.deepEqual(c22Over(decks), [], 'every C-22 page within the budget of its kind');
    assert.deepEqual(c22Max, C22_LAYOUT.textBoxes, 'the largest count of each kind in these decks equals its budget (a table page and a table-less page both drawn)');
    // negative control: a fifth text box on a table page fails the by-page check, which the component's single budget misses
    const doctored = decks.map((d) => ({ label: d.label, inv: structuredClone(d.inv) }));
    const tp = doctored.flatMap((d) => d.inv.slides).find((x) => compOfSlide(x) === 'C-22' && x.shapes.some((y) => y.kind === 'table'))!;
    tp.shapes.push({ ...tp.shapes.find((x) => x.hasText && x.text.trim() !== '')!, name: 'C-22 doctored' });
    assert.equal(c22Over(doctored).length, 1, 'a table page with 5 text boxes fails');
    assert.deepEqual(budgetFaults(doctored, BUDGETS).over.filter((x) => x.startsWith('C-22')), [], 'the single budget alone would let it pass');
    // Negative controls: one text box more than the budget on a doctored slide fails (a one-number and a two-number budget).
    const boxesOf = (s: Slide) => s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
    /** Every deck copied; on the fullest slide of `comp` (first or continued), `extra` text boxes more. */
    const plusOne = (comp: string, first: boolean, extra = 1): InvDeck[] => {
      const out = decks.map((d) => ({ label: d.label, inv: structuredClone(d.inv) }));
      const cands = out.flatMap((d) => d.inv.slides.filter((x, i) => compOfSlide(x) === comp && (i === 0 || compOfSlide(d.inv.slides[i - 1]!) !== comp) === first));
      const s = cands.sort((p, q) => boxesOf(q) - boxesOf(p))[0]!;
      for (let i = 0; i < extra; i++) s.shapes.push({ ...s.shapes.find((x) => x.hasText && x.text.trim() !== '')!, name: `${comp} doctored ${i}` });
      return out;
    };
    assert.deepEqual(budgetFaults(plusOne('C-13', true, 10 - f.max['C-13']!.first + 1), BUDGETS).over, [...GAP_OVER_DECLARED_BUDGET, 'C-13 | first slide | 11 text boxes, declared 10'].sort());
    assert.deepEqual(budgetFaults(plusOne('C-13', true, 10 - f.max['C-13']!.first), BUDGETS).over, [...GAP_OVER_DECLARED_BUDGET].sort(), 'a slide AT the budget passes');
    const c16 = f.max['C-16']!.first;
    assert.deepEqual(budgetFaults(plusOne('C-16', true, 5 - c16), BUDGETS).over, [...GAP_OVER_DECLARED_BUDGET, 'C-16 | first slide | 5 text boxes, declared 4'].sort());
    assert.deepEqual(budgetFaults(decks, { ...BUDGETS, 'C-17': undefined as unknown as number }).without, ['C-17']);
  });

  test('no two shapes with the same geometry and fill', async () => {
    const same: string[] = [];
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        const solid = s.shapes.filter((x) => x.kind === 'shape' || x.kind === 'picture');
        for (const [i, a] of solid.entries()) for (const b of solid.slice(i + 1)) {
          if (a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.geom === b.geom && a.fill === b.fill) same.push(`${compOfSlide(s)} | ${roleName(a.name)} / ${roleName(b.name)}`);
        }
      }
    }
    assert.deepEqual(uniq(same), GAP_SAME_GEOMETRY, 'EXPECTED GAP: shapes with the same geometry and fill');
  });
});

describe('AC-20 no PAN-shaped string in any slide, note or embedded workbook', () => {
  const PAN = /(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])/;
  test('the PAN shape is recognised (a token assembled at run time, as the cg fixtures do)', () => {
    const token = ['ABCDE', String(1234), 'F'].join('');
    assert.ok(PAN.test(`holder ${token} lot`));
    assert.ok(!PAN.test('AQZ-F001 Large Cap Fund'));
  });
  test('every deck: slide and notes text, every XML part, every embedded workbook part and cell', async () => {
    for (const d of await DECKS()) {
      for (const [n, t] of Object.entries(d.text.parts)) assert.ok(!PAN.test(t), `${d.label} ${n}`);
      for (const s of d.inv.slides) assert.ok(!PAN.test(s.notes), `${d.label} slide ${s.index} notes`);
      for (const [n, b] of Object.entries(d.text.embedded)) {
        for (const [p, t] of Object.entries(b.parts)) assert.ok(!PAN.test(t), `${d.label} ${n} ${p}`);
        for (const c of b.cells) assert.ok(!PAN.test(String(c.v)), `${d.label} ${n} ${c.at}`);
      }
    }
    // NOT TESTABLE YET: "with `cg-statement` loaded". The capital-gains statement upload (D-036) is not in the store, so the
    // deck cannot be made with one loaded; this check runs on today's decks only.
  });
});
