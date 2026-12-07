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
//     sectionBand 9.5, insightLabel 8.5, insightText 9.5.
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
//   CMV 6,80,00,000 = 6.80 Cr. The asset pie (C-08) by hand: Equity 2.50 + 1.80 + 0.70 = 5.00 / 6.80 = 73.5294%,
//   Debt 1.20 / 6.80 = 17.6471%, Hybrid 0.60 / 6.80 = 8.8235%; its embedded workbook holds the same three numbers.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Shape, Slide, SlideInventory } from '../helpers/slide-inventory.ts';
import { slideInventory, parseXml, all, kid } from '../helpers/slide-inventory.ts';
import { bookRow, committedLookthroughSources } from '../helpers/lookthrough.ts';
import { loadSheetJS, REPO } from '../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { MF_NAME, MF2_NAME, deckText, familyWiring, pageLogos, type DeckText } from '../helpers/two-families.ts';
import { baseWith, runFamily, type FamilyRun } from '../helpers/full-review.ts';
import { FAULTS, faultLines, packageFaults, readPackage, rangeCells, targets, typeOf } from '../helpers/pptx-package.ts';
import { FUND_HEADER, BENCH_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { deckInputsOf, deckSourceOf } from '../../app/src/ui/store.ts';
import { deckPlanOf, DECK_PREVIEW_MARKER } from '../../app/src/views/deck-picker-vm.ts';
import { buildPicker } from '../../app/src/exports/pptx/deck-picker.ts';
import { C08_LAYOUT } from '../../app/src/exports/pptx/components/C-08-asset-allocation.ts';

type Tokens = { font: string; colour: Record<string, string>; category: Record<string, string>; liquidity: Record<string, string>; type: Record<string, number> };
const TOKENS = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'tokens.json'), 'utf8')) as Tokens;
const FACE = TOKENS.font.split(',')[0]!.trim();
const T = TOKENS.type;
const hex = (token: string): string => TOKENS.colour[token]!.slice(1).toUpperCase();

// ---- the family ---------------------------------------------------------------------------------------------------------
const ONE = 'AQZ Client One';
const TWO = 'AQZ Client Two';
const ADV = 'AQZ Adviser';
const DEBT_NAME = Object.keys(committedLookthroughSources().DEBT_ANALYTICS as Record<string, unknown>).sort().find((k) => /Corporate Bond Fund-Reg\(G\)/.test(k))!;
const row = (name: string, asset: string, mv: number, invested: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested, ...o });
const FAMILY: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, 20000000, { client: ONE, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F001', cat: 'Large Cap Fund' }),
  row(MF2_NAME, 'Equity', 18000000, 15000000, { client: ONE, dist: ADV, amc: 'AQZ South Mutual Fund', folio: 'AQZ-F002', cat: 'Flexi Cap Fund' }),
  row(DEBT_NAME, 'Debt', 12000000, 11000000, { client: TWO, dist: ADV, amc: 'AQZ North Mutual Fund', folio: 'AQZ-F003', cat: 'Corporate Bond Fund' }),
  row('AQZ Balanced Advantage Fund', 'Hybrid', 6000000, 5500000, { client: ONE, dist: ADV, amc: 'AQZ South Mutual Fund', folio: 'AQZ-F004', cat: 'Balanced Advantage Fund' }),
  row('AQZ Value Strategy PMS', 'Equity', 7000000, 6000000, { client: TWO, dist: ADV, product: 'PMS', folio: 'AQZ-F005' }),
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
const RUNS = (() => {
  let p: Promise<Run[]> | null = null;
  return () => (p ??= Promise.all([runScope('family'), runScope('client one')]));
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
/** Sizes of §2.2 and §3 that tokens.json has no key for (reported; the document's size is used). */
const DOC_ONLY: Record<string, number> = { titleSlideName: 54, titleSlideReport: 28, dividerTitle: 40, factValue: 11, verdictHeadline: 11.5, verdictSentence: 10.5, attentionDiagnosis: 10, attentionEvidence: 8.5, narrative: 10 };

type RunInfo = { size: number | null; bold: boolean; italic: boolean; colour: string | null; text: string };
/** The size a run's role asks (a number, or the sizes allowed), from the shape's name (§2.2, §3); null: no role known. */
function roleSize(comp: string, name: string, kind: Shape['kind'], r: RunInfo): { role: string; sizes: number[] } | null {
  const n = roleName(name);
  if (r.italic && r.colour === hex('textFootnote')) return { role: 'footnote (italic #6B6B6B run)', sizes: [T.footnote!] };
  if (kind === 'table') return comp === 'C-19' || comp === 'C-20' ? { role: 'table (dense component)', sizes: [T.table!, T.dense!] } : { role: 'table', sizes: [T.table!] };
  if (n === 'chrome title') return { role: 'title', sizes: [T.title!] };
  if (n === 'chrome footnote' || n === 'chrome preview marker' || / notes$/.test(n)) return { role: 'footnote', sizes: [T.footnote!] };
  if (/ kpi \w+ value$/.test(n)) return { role: 'kpiValue', sizes: [T.kpiValue!] };
  if (/ kpi \w+ label$/.test(n) || n === 'C-07 Fn label') return { role: 'kpiLabel', sizes: [T.kpiLabel!] };
  if (n === 'C-07 Fn value') return { role: 'facts strip value (§3, no token)', sizes: [DOC_ONLY.factValue!] };
  if (n === 'C-07 verdict text') return r.bold ? { role: 'verdict label (insightLabel)', sizes: [T.insightLabel!] } : { role: 'verdict sentence (§3, no token)', sizes: [DOC_ONLY.verdictSentence!] };
  if (n === 'C-07 attention N') return r.bold ? { role: 'attention diagnosis (§3, no token)', sizes: [DOC_ONLY.attentionDiagnosis!] } : { role: 'attention evidence (§3, no token)', sizes: [DOC_ONLY.attentionEvidence!] };
  if (/ (label|panel title|section label|heading)$/.test(n)) return { role: 'panelHeading', sizes: [T.panelHeading!] };
  if (n === 'C-01 cover text') return { role: 'title slide (§2.2, no token)', sizes: [DOC_ONLY.titleSlideName!, DOC_ONLY.titleSlideReport!] };
  if (n === 'C-03 divider title' || n === 'C-06 closing text') return { role: 'divider title (§2.2, no token)', sizes: [DOC_ONLY.dividerTitle!] };
  if (comp === 'C-13' && / bullets$/.test(n)) return { role: 'narrative observation body (§2.2 Q-44, no token)', sizes: [10, 10.5, 11] };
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
// Where each would change (app code, not changed here):
//   sizes, C-07: components/C-07-review-snapshot.ts factTile (the facts strip value: kpiValue 13.5, or dense 8 for a status
//     text) and renderC07Once (attention rows and "working none" at typeSize('dense') 8; the verdict sentence at insightText
//     9.5); C-07 is not declared dense, so its 8 pt body runs also break the row's own words ("8 pt only in components declared
//     dense"). C-13: components/C-13-observations-narrative.ts (the bullets at body 9; §2.2 asks 10 to 11, Q-44 default).
//     tokens.json has no key for any §3 size used here (11, 11.5, 10.5, 10, 8.5 body) nor for 54 and 40 (C-01 COVER_TEXT_PT,
//     C-03 and C-06 DIVIDER_TITLE_PT): app/src/config/tokens.json "type".
//   overlap, C-11: components/C-15-analytics-equity.ts renderFlow draws the AMC cap line across the bars; C-11 declares no
//     layering (only C-08 does, C08_LAYOUT.layering).
//   text-box budget: every content component but C-08 (its *_LAYOUT constant), §8 item 7.
/** Runs whose size is not their role's (§2.2, §3), as "component | shape role | size -> role sizes". */
const GAP_SIZES: string[] = [
  'C-07 | C-07 Fn value (facts strip value (§3, no token)) | 13.5 pt bold -> 11 pt',
  'C-07 | C-07 Fn value (facts strip value (§3, no token)) | 8 pt -> 11 pt',
  'C-07 | C-07 attention N (attention diagnosis (§3, no token)) | 8 pt bold -> 10 pt',
  'C-07 | C-07 attention N (attention evidence (§3, no token)) | 8 pt -> 8.5 pt',
  'C-07 | C-07 attention N (attention evidence (§3, no token)) | 8 pt italic -> 8.5 pt',
  'C-07 | C-07 verdict text (verdict sentence (§3, no token)) | 9.5 pt -> 10.5 pt',
  'C-07 | C-07 working none (body) | 8 pt italic -> 9 pt',
  'C-13 | C-13 risk bullets (narrative observation body (§2.2 Q-44, no token)) | 9 pt -> 10 or 10.5 or 11 pt',
];
/** Sizes used that tokens.json does not hold (§2.2: "a size that is not a token ... fails"). */
const GAP_SIZES_NOT_TOKENS: number[] = [40, 54];
/** Objects outside the content area on content slides (§1), as "component | shape". */
const GAP_CONTENT_AREA: string[] = [];
/** Pairs of objects that overlap without one containing the other (§8 item 5), as "component | a / b". */
const GAP_OVERLAPS: string[] = ['C-11 | C-11 houses bar N / C-11 cap line'];
/** Pairs of shapes with identical geometry and fill (§8 item 7). */
const GAP_SAME_GEOMETRY: string[] = [];
/** Components drawn today with no declared text-box budget (§8 item 7: only C-08 declares one, C08_LAYOUT). */
const GAP_NO_BUDGET: string[] = ['C-07', 'C-11', 'C-13', 'C-15', 'C-16', 'C-17', 'C-21', 'C-22', 'C-24'];

describe('AC-20 the decks under test (Review Only, family scope and one client)', () => {
  test('the components of the full decks and the downloads the picker offers', async () => {
    const [fam, cli] = await RUNS();
    const comps = (d: Deck): string[] => d.inv.slides.map(compOfSlide);
    assert.deepEqual(comps(fam!.decks[0]!), ['C-01', 'C-07', 'C-03', 'C-08', 'C-11', 'C-13', 'C-03', 'C-15', 'C-15', 'C-16', 'C-16', 'C-17', 'C-24', 'C-03', 'C-22', 'C-22', 'C-22', 'C-22', 'C-05', 'C-06']);
    assert.deepEqual(comps(cli!.decks[0]!), ['C-01', 'C-07', 'C-03', 'C-11', 'C-03', 'C-15', 'C-15', 'C-17', 'C-24', 'C-03', 'C-21', 'C-05', 'C-06']);
    assert.deepEqual(fam!.decks.map((d) => d.label.replace('family ', '')), ['full deck', 'section 2 slide', 'section download review-snapshot', 'section download portfolio-overview', 'section download observations', 'section download analytics-overlap', 'section download holdings-performance']);
    assert.deepEqual(cli!.decks.map((d) => d.label.replace('client one ', '')), ['full deck', 'section 2 slide', 'section download review-snapshot', 'section download portfolio-overview', 'section download analytics-overlap', 'section download holdings-performance']);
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
        for (const p of s.shapes.filter((x) => x.kind === 'picture')) assert.ok(/logo$/.test(p.name), `${d.label} slide ${s.index}: the picture ${p.name} is a logo, not a chart or table`);
      }
      // no two charts share an embedded workbook
      const embs = d.inv.slides.flatMap((s) => s.charts.map((c) => c.embedding));
      assert.equal(new Set(embs).size, embs.length, d.label);
    }
    // What exists today: the two pies of C-08 (asset class and liquidity), in the family's full deck, its section 2 slide
    // and its portfolio-overview download, and in the client's section 2 slide (section 2 is the family's). Bars on C-11,
    // C-15 and C-16 are drawn as shapes beside native tables: the owner-accepted default for the analytics slides.
    assert.deepEqual(counts, { 'C-08 asset pie': 4, 'C-08 liquidity pie': 4 });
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
    // By hand (header): Equity 5.00 / 6.80, Debt 1.20 / 6.80, Hybrid 0.60 / 6.80 of the family's CMV.
    const fam = (await RUNS())[0]!.decks[0]!;
    const pie = fam.inv.slides.flatMap((s) => s.charts).find((c) => c.name === 'C-08 asset pie')!;
    const byCat = Object.fromEntries(pie.categories.map((k, i) => [k, pie.values[i]!]));
    assert.deepEqual(Object.keys(byCat).sort(), ['Debt', 'Equity', 'Hybrid']);
    assert.ok(Math.abs(byCat.Equity! - (5.0 / 6.8) * 100) < 1e-9 && Math.abs(byCat.Equity! - 73.5294) < 1e-4);
    assert.ok(Math.abs(byCat.Debt! - 17.6471) < 1e-4 && Math.abs(byCat.Hybrid! - 8.8235) < 1e-4);
    const nums = fam.text.embedded[pie.embedding!]!.cells.filter((x) => typeof x.v === 'number').map((x) => x.v as number).sort((a, b) => b - a);
    assert.deepEqual(nums.map((v) => Math.round(v * 1e4) / 1e4), [73.5294, 17.6471, 8.8235]);
  });

  test('legend colours by category name (§2.1, §2.4) and the slice outlines', async () => {
    for (const d of await DECKS()) {
      for (const c of d.inv.slides.flatMap((s) => s.charts)) {
        const map = c.name === 'C-08 liquidity pie' ? TOKENS.liquidity : TOKENS.category;
        assert.deepEqual(c.pointColours, c.categories.map((k) => hex(map[k]!)), `${d.label} ${c.name}`);
        if (c.categories.length === 1) assert.deepEqual([c.seriesLine, ...c.pointLines], [null, null], `${d.label} ${c.name}: one slice, no outline`);
        else for (const l of [c.seriesLine, ...c.pointLines]) assert.deepEqual(l, { width: 0.75, colour: hex('grey75') }, `${d.label} ${c.name}`);
        assert.equal(c.legend?.size, T.legend);
        assert.equal(c.legend?.font, FACE);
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
          if (/ (table|matrix|legend)$/.test(sh.name)) assert.equal(sh.kind, 'table', `${d.label} slide ${s.index} ${sh.name}`);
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
    assert.deepEqual(uniq([...names]), ['C-08 table', 'C-11 houses table', 'C-15 companies table', 'C-15 counts table', 'C-15 marketCap table', 'C-15 sectors table',
      'C-16 buckets table', 'C-16 bucketsOfCredit table', 'C-16 inDefault table', 'C-16 issuers table', 'C-16 key table', 'C-16 ratings table',
      'C-17 legend', 'C-17 matrix', 'C-21 table', 'C-22 table', 'C-24 contributors table']);
  });

  test('pictures: only the supplied logo; every image part and what references it', async () => {
    const logos = pageLogos();
    const logoBytes = logos.map((l) => Buffer.from(l.dataUri.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
    const referers = new Set<string>();
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      const media = pkg.parts.filter((p) => /^ppt\/media\//.test(p));
      for (const m of media) {
        const from = [...pkg.rels].filter(([, rs]) => rs.some((r) => r.part === m)).map(([src]) => src);
        assert.equal(from.length, 1, `${d.label} ${m}: one referer`);
        assert.match(from[0]!, /^ppt\/slides\/slide\d+\.xml$/);
        assert.ok(logoBytes.some((b) => Buffer.compare(b, Buffer.from(pkg.z.files.get(m)!)) === 0), `${d.label} ${m} is the supplied logo, byte for byte`);
      }
      const pics = d.inv.slides.flatMap((s) => s.shapes.filter((x) => x.kind === 'picture').map((x) => `${compOfSlide(s)} ${x.name}`));
      for (const p of pics) referers.add(p);
      assert.equal(pics.length, media.length, `${d.label}: one image part per picture`);
      assert.deepEqual(d.inv.backgroundPictures, [], `${d.label}: no background picture on a master or layout`);
      for (const s of d.inv.slides) assert.ok(![...s.xml.matchAll(/<p:bg>[\s\S]*?<\/p:bg>/g)].some((m) => m[0].includes('<a:blip')), `${d.label} slide ${s.index}: no background picture`);
    }
    // The cover (C-01) draws its artwork as native shapes today: no artwork is supplied (frame-build opts.artwork null).
    assert.deepEqual(uniq([...referers]), ['C-03 placeholder logo', 'C-05 chrome logo', 'C-06 placeholder logo', 'C-07 chrome logo', 'C-08 chrome logo', 'C-11 chrome logo', 'C-13 chrome logo',
      'C-15 chrome logo', 'C-16 chrome logo', 'C-17 chrome logo', 'C-21 chrome logo', 'C-22 chrome logo', 'C-24 chrome logo']);
  });
});

describe('AC-20 fonts and sizes', () => {
  test('fonts: every typeface on the slides and in the charts is Cambria (latin, east-asian, complex script); no run falls back', async () => {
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
      // EXPECTED GAP (fonts, file properties only): docProps/app.xml lists "Arial" and "Calibri" as the fonts used, written by
      // PptxGenJS; the slides use neither. No run is affected. App file: app/src/exports/pptx/postprocess.ts (postprocessDeck).
      const app = pkg.text('docProps/app.xml');
      assert.match(app, /<vt:lpstr>Arial<\/vt:lpstr>\s*<vt:lpstr>Calibri<\/vt:lpstr>/, `${d.label}: today's app.xml font list`);
      assert.doesNotMatch(app, new RegExp(`<vt:lpstr>${FACE}</vt:lpstr>`));
    }
  });

  test('sizes: every run at its role\'s size (§2.2, §3); the sizes used against tokens.json', async () => {
    const off: string[] = [];
    const unknown: string[] = [];
    const used = new Set<number>();
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        for (const { shape, run } of runsOf(s)) {
          const comp = compOfName(shape.name) ?? compOfSlide(s);
          assert.notEqual(run.size, null, `${d.label} slide ${s.index} ${shape.name}: a run without a size (it would take 18 pt)`);
          used.add(run.size!);
          const role = roleSize(comp, shape.name, shape.kind, run as RunInfo);
          if (role === null) { unknown.push(`${comp} | ${roleName(shape.name)}`); continue; }
          if (!role.sizes.includes(run.size!)) off.push(`${comp} | ${roleName(shape.name)} (${role.role}) | ${run.size} pt${run.bold ? ' bold' : ''}${run.italic ? ' italic' : ''} -> ${role.sizes.join(' or ')} pt`);
        }
        for (const c of s.charts) {
          used.add(c.legend!.size!);
          assert.equal(c.defaults.size, T.chartLabel, `${d.label} ${c.name} label defaults`);
          for (const l of c.labels.filter((x) => !x.deleted)) { assert.equal(l.size, T.chartLabel); assert.equal(l.font, FACE); }
        }
      }
    }
    assert.deepEqual(uniq(unknown), [], 'every shape that holds text has a role');
    assert.deepEqual(uniq(off), GAP_SIZES, 'EXPECTED GAP: runs not at their role\'s size');
    const tokenSizes = new Set(Object.values(T));
    assert.deepEqual([...used].filter((x) => !tokenSizes.has(x)).sort((a, b) => a - b), GAP_SIZES_NOT_TOKENS, 'EXPECTED GAP: sizes that are not tokens');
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
          assert.ok(b.l >= -EPS && b.t >= -EPS && b.r <= 960 + EPS && b.b <= 540 + EPS, `${d.label} slide ${s.index} ${sh.name} (${sh.x}, ${sh.y}, ${sh.w} x ${sh.h}) runs off the slide`);
          if (PLACEHOLDER_SLIDES.has(comp) || isChrome(sh.name)) continue;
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
            // C-08 declares one layering that is not containment: the gold rule along the lower edge of the header bar.
            const declared = C08_LAYOUT.layering.some((l) => !l.contained && [a.name, b.name].includes(l.under) && l.over.some((o) => [a.name, b.name].includes(o)));
            if (!declared) partial.push(`${comp} | ${roleName(a.name)} / ${roleName(b.name)}`);
          }
        }
      }
    }
    assert.deepEqual(uniq(partial), GAP_OVERLAPS, 'EXPECTED GAP: objects that overlap without layering');
  });

  test('no placeholder on a slide, no "Click to add" text, no notes page without its slide, no empty or zero-size text box', async () => {
    for (const d of await DECKS()) {
      const pkg = readPackage(d.bytes);
      for (const s of d.inv.slides) {
        assert.ok(!/<p:ph\b/.test(s.xml), `${d.label} slide ${s.index}: a placeholder`);
        for (const sh of s.shapes) {
          assert.ok(sh.w > 0 && sh.h > 0, `${d.label} slide ${s.index} ${sh.name}: zero size`);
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
  test('C-08\'s declared text-box budget; the other components declare none', async () => {
    const without = new Set<string>();
    for (const d of await DECKS()) {
      for (const s of d.inv.slides) {
        const comp = compOfSlide(s);
        const boxes = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
        if (comp === 'C-08') {
          const first = s.shapes.some((x) => / kpi /.test(x.name));
          assert.ok(boxes <= (first ? C08_LAYOUT.textBoxBudget.first : C08_LAYOUT.textBoxBudget.continued), `${d.label} slide ${s.index}: ${boxes} text boxes`);
        } else if (!PLACEHOLDER_SLIDES.has(comp)) without.add(comp);
      }
    }
    assert.deepEqual(uniq([...without]), GAP_NO_BUDGET, 'EXPECTED GAP: components with no declared text-box budget');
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
