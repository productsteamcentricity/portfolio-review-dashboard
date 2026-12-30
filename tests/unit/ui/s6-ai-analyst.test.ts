// covers: U-32 U-33 E-69 E-88
// W-178: the AI Analyst's block of section 6 (its controls), its C-40 slides and its workbook sheet, on family-a in the real
// store with the real wiring and the live page's ranks served as the MF Screener data pack (tests/helpers/ai-analyst.ts). The
// engine's figures are compared with the live page in tests/parity/ai-analyst.parity.test.ts and worked by hand in
// tests/unit/ai-analyst/plan.test.ts; here: the controls, each slide cell for cell against its view-model (also with long
// names, many rows and no holding acted on), the sheet, and the Review Only files unchanged. Read as zip and XML only.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Store } from '../../../app/src/ui/store.ts';
import type { AiaResult } from '../../../app/src/engine/ai-analyst/types.ts';
import { nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { PROVISIONAL_PLAN } from '../../../app/src/views/ai-analyst-vm.ts'; // CR-0041
import { proseCopy } from '../../../app/src/exports/pptx/prose.ts'; // the slide's words (D-029)
import { familyAWithPack, liveRanksPack } from '../../helpers/ai-analyst.ts';
import { familyA } from '../../helpers/rebalancing-plan.ts';
import { AIA, aiaScreenVM, aiaSheetRows } from '../../../app/src/views/ai-analyst-vm.ts';
import { aiaOverwriteQuestion, aiaPlanRows } from '../../../app/src/engine/ai-analyst/apply.ts';
import { unitStep, valuePerUnit } from '../../../app/src/engine/plan-units.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import { deckPlanOf, R_AIA_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import {
  c40NaRows, c40PairRows, c40RationaleRows, c40Renderer, c40Summary, C40_PAIR_COLW, C40_PAIR_HEADS, C40_RATIONALE_HEADS, C40_TITLE, c40Text,
} from '../../../app/src/exports/pptx/components/C-40-ai-analyst.ts';
import { renderWide } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { AI_ANALYST_SHEET } from '../../../app/src/exports/xlsx/sheets/ai-analyst.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';

const lib = loadPptxGenJS();
const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, lib.JSZip)).slides;
const titled = (slides: Slide[], title: string): Slide[] => slides.filter((s) => s.shapes.some((o) => o.name === 'chrome title' && o.text.startsWith(title.toUpperCase())));
const tableText = (s: Slide, i = 0): string[][] => s.tables[i]!.rows.map((r) => r.cells.map((c) => c.text));
const flat = (rows: string[][]): string[][] => rows.map((r) => r.map(c40Text)); // CR-0043: a line to a line, a difference as the deck writes it
type VNode = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
/** The elements of a hookless tree with an id, by id (function components called through). */
function byId(node: unknown, out = new Map<string, VNode>()): Map<string, VNode> {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) byId(n, out); return out; }
  const v = node as VNode;
  if (typeof v.type === 'function') return byId((v.type as (p: unknown) => unknown)(v.props), out);
  if (typeof v.props?.id === 'string') out.set(v.props.id, v);
  byId(v.props?.children, out);
  return out;
}

describe('W-178: the block in section 6 and its controls', () => {
  test('folded until opened; Apply calls the store; the draft says it is a draft; without a pack it says what cannot be done', async () => {
    const { AiAnalystView } = await loadTsx('app/src/ui/sections/s6-ai-analyst.tsx') as { AiAnalystView: (p: unknown) => unknown };
    const store = await familyAWithPack();
    const s = store.get();
    const vm = aiaScreenVM(s.aiAnalyst, s.aiaError, s.review!.displayUnit);
    assert.equal(vm.kind, 'draft');
    const calls: string[] = [];
    const tree = AiAnalystView({ vm, open: false, applied: null, status: null, onToggle: (o: boolean) => calls.push(`toggle:${o}`), onApply: () => calls.push('apply') }) as VNode;
    assert.equal(tree.props.open, false, 'folded when not in use');
    const ids = byId(tree);
    (ids.get('aia-apply')!.props.onClick as () => void)();
    (tree.props.onToggle as (e: unknown) => void)({ currentTarget: { open: true } });
    assert.deepEqual(calls, ['apply', 'toggle:true']);
    assert.ok(ids.has('aia-draft') && !ids.has('aia-pack'));
    assert.ok(String((ids.get('aia-draft')!.props.children as unknown[])[0]).startsWith(AIA.draft));
    for (const id of ['aia-kpis', 'aia-boxes', 'aia-pairs', 'aia-table-note', 'aia-method']) assert.ok(ids.has(id), id);
    // D514: what comes to no unit is said once, under the counts, and only then (the sentences: tests/unit/ai-analyst/plan.test.ts)
    assert.ok(vm.kind === 'draft' && vm.noUnits === null && !ids.has('aia-no-unit'));
    const said = byId(AiAnalystView({ vm: { ...vm, noUnits: 'Sample ETF: nothing is sold.' }, open: true, applied: null, status: null, onToggle: () => {}, onApply: () => {} }));
    assert.equal(said.get('aia-no-unit')!.props.children, 'Sample ETF: nothing is sold.');
    // without a pack: the absence sentence, and no score
    const bare = familyA().get();
    const v2 = aiaScreenVM(bare.aiAnalyst, bare.aiaError, bare.review!.displayUnit);
    assert.ok(v2.kind === 'draft' && v2.packNote!.startsWith(`${PROVISIONAL_PLAN} MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown.`));
    assert.ok(v2.kind === 'draft' && v2.blocks.every((b) => b.rows[0]!.src!.score === 'no pack loaded'));
    assert.deepEqual(aiaScreenVM(null, null, null), { kind: 'none', text: AIA.noReview });
    assert.deepEqual(aiaScreenVM(null, 'boom', 'crore'), { kind: 'failed', text: `${AIA.failed}boom` });
  });

  test('Apply writes ordinary plan rows that release what the draft releases, to 0.001 unit; asks before overwriting; the badge follows edits', async () => {
    const { appliedOf } = await loadTsx('app/src/ui/sections/s6-ai-analyst.tsx') as { appliedOf: (s: unknown, p: number | null) => { text: string; warn: boolean } | null };
    const store = await familyAWithPack();
    const P = store.get().aiAnalyst!;
    assert.equal(aiaOverwriteQuestion(store.get().scenario.plan), null, 'an empty plan is written without a question');
    const r = store.applyAiDraft()!;
    assert.deepEqual(r, { rows: P.recs.length, releasing: P.recs.filter((x) => x.action !== 'Retain').length, refused: [] });
    const out = store.scenarioOutcome()!;
    assert.ok(out.kind === 'applied');
    // CR-0070: a sale is a number of units, so each holding sold in part can be half of 0.001 unit (D487: of a whole one, where it trades in those) away
    // from the draft's amount, in value, and a paisa; in rupees a paisa
    const half = (h: Holding): number => 1 + (unitStep(h) / 2) * (valuePerUnit(h) ?? 0);
    const part = P.recs.flatMap((r, i) => (r.action === 'Partial Rebalance' ? [{ i, asked: Math.round(r.release * 1e9), room: r.members.reduce((sum, m) => sum + half(store.get().review!.holdings.find((h) => h.id === m.id)!), 0) }] : []));
    const room = part.reduce((sum, x) => sum + x.room, 0);
    assert.ok(part.length > 0 && room < 500, `${part.length} sales in part, ${room} paise`);
    for (const x of part) assert.ok(Math.abs(out.rows[x.i]!.paise - x.asked) <= x.room, `row ${x.i + 1}: ${out.rows[x.i]!.paise} for ${x.asked}, room ${x.room}`);
    assert.ok(Math.abs(out.totals.released - Math.round(P.summary!.released * 1e9)) <= room + part.length); // the draft's own sum in Crore, its parts each to the paisa
    assert.equal(out.totals.portfolioAfter, out.totals.portfolio - out.totals.released + out.totals.deployed);
    assert.equal(out.after.reduce((sum, h) => sum + (h.cmv.kind === 'value' ? Math.round(h.cmv.v * 1e9) : 0), 0), out.totals.portfolioAfter);
    assert.equal(out.totals.deployed, out.totals.released - out.totals.unallocated);
    assert.deepEqual(appliedOf(store.get(), out.totals.released), { text: AIA.applied, warn: false });
    assert.match(aiaOverwriteQuestion(store.get().scenario.plan)!, /^The rebalancing plan already has 12 rows\./);
    // the rows stay editable: a rationale edited, a row removed; the badge then says what the plan releases now
    const first = store.get().scenario.plan.rows.find((x) => x.action === 'Partial Rebalance')!;
    const { id, ...rest } = first;
    store.dispatch({ type: 'plan-row-change', id, row: { ...rest, rationale: 'Edited by the analyst.' } as never });
    assert.equal(store.get().scenario.plan.rows.find((x) => x.id === id)!.rationale, 'Edited by the analyst.');
    store.dispatch({ type: 'plan-row-remove', id });
    const now = store.scenarioOutcome()!;
    assert.ok(now.kind === 'applied');
    const a = appliedOf(store.get(), now.totals.released)!;
    assert.equal(a.warn, true);
    assert.match(a.text, /^Applied, but the plan has been edited since: it releases ₹\d+\.\d\d Cr against this draft’s ₹3\.27 Cr\.$/);
    // apply again: the plan is the draft's again (old rows removed, new ones added, each with its audit entry)
    store.applyAiDraft();
    assert.equal(store.get().scenario.plan.rows.length, P.recs.length);
    assert.deepEqual(appliedOf(store.get(), null), { text: AIA.applied, warn: false });
    assert.ok(store.get().scenario.audit.length >= 2 * P.recs.length + 2);
  });
});

async function rbFiles(): Promise<{ store: Store; w: NodeWiring; slides: Slide[]; ids: string[]; book: Uint8Array }> {
  const w = nodeWiring();
  const store = await familyAWithPack(w);
  store.applyAiDraft();
  store.dispatch({ type: 'plan-cash', on: true });
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  await store.exportWorkbook();
  return { store, w, slides: await inv(w.last.pptx!.bytes), ids: out.slideIds, book: w.last.xlsx!.bytes };
}
let cached: ReturnType<typeof rbFiles> | null = null;
const rb = () => (cached ??= rbFiles());

describe('W-178: C-40, the With Rebalancing deck only', () => {
  test('a toggle of the Rebalancing section, after the analytics (CR-0035); the summary as its view-model; absent at a client scope', async () => {
    const { ids, slides, store } = await rb();
    const at = ids.indexOf('C-40');
    assert.ok(at > ids.indexOf('C-17:post') && at < ids.indexOf('C-03:annexure'));
    const P = store.get().aiAnalyst!;
    const s = c40Summary(P, 'crore');
    const sum = titled(slides, `${C40_TITLE}: Rebalancing Plan`);
    assert.equal(sum.length, 1);
    // CR-0049: the three figures are one native strip, a cell each, before the two tables
    assert.deepEqual(tableText(sum[0]!, 0)[0]!.filter((x) => x !== ''), s.kpis.map((k) => `${k.value}\n${k.label}`));
    assert.deepEqual(tableText(sum[0]!, 1), [s.actions.heads, ...s.actions.rows.map((r) => r.map((c) => c.text))]);
    assert.deepEqual(tableText(sum[0]!, 2), [s.effect.heads, ...s.effect.rows.map((r) => r.map((c) => c.text))]);
    assert.ok(sum[0]!.shapes.some((x) => x.name === 'chrome footnote' && x.text.startsWith('*A draft for the adviser, not an instruction.')));
    const plan = deckPlanOf({ ...deckInputsOf(store.get())!, scopeKey: `client:${store.get().review!.clients[0]!.id}` });
    assert.equal(plan.manifest.slides.find((x) => x.id === 'C-40')!.reason, R_AIA_SCOPE);
  });

  test('the table and the rationale cell for cell equal to their view-models', async () => {
    const { slides, store } = await rb();
    const P = store.get().aiAnalyst!;
    const pairs = titled(slides, `${C40_TITLE}: Rebalancing`).filter((x) => !x.shapes.some((o) => o.name === 'chrome title' && o.text.includes('PLAN')));
    assert.deepEqual(tableText(pairs[0]!)[0], [...C40_PAIR_HEADS]);
    assert.deepEqual(pairs.flatMap((x) => tableText(x).slice(1)), flat(proseCopy(c40PairRows(P, 'crore')).map((r) => r.cells.map((c) => c.text))));
    const rat = titled(slides, `${C40_TITLE}: Analyst Rationale`);
    assert.deepEqual(tableText(rat[0]!)[0], [...C40_RATIONALE_HEADS]);
    assert.deepEqual(rat.flatMap((x) => tableText(x).slice(1)), flat(proseCopy(c40RationaleRows(P, 'crore')).map((r) => r.cells.map((c) => c.text))));
  });

  test('long names, many rows, nothing acted on: every row once, over as many pages as it needs; no draft, no C-40', async () => {
    const { store } = await rb();
    const P = store.get().aiAnalyst!;
    const acting = P.recs.find((r) => r.action !== 'Retain' && r.destinations.length > 0)!;
    const long = 'A synthetic fund with a very long name that wraps over several lines of its column '.repeat(3);
    const many: AiaResult = { ...P, recs: Array.from({ length: 60 }, (_, i) => ({ ...acting, name: `${i} ${long}` })) };
    const pptx = new lib.PptxGenJS() as unknown as PptxPresentation;
    pptx.defineLayout?.({ name: 'W', width: 13.333, height: 7.5 });
    const rows = c40PairRows(many, 'crore');
    const r = renderWide(pptx, { id: 'C-40', title: C40_TITLE, label: 'x', heads: C40_PAIR_HEADS, colW: C40_PAIR_COLW, rows, lead: ['Synthetic.'], general: [], logo: null, measure: cambria, previewMarker: null });
    assert.ok(r.pages > 5);
    for (const row of rows.filter((x) => x.cells[0]!.text !== '' && !x.total)) assert.equal(r.figures.filter((f) => f.row === row.key && f.col === 0).length, 1, row.key);
    assert.equal(r.figures.filter((f) => f.row === 'grand' && f.col === 0).length, r.pages, 'the grand total closes every page');
    // nothing acted on: the summary and the not-assessed table only (the table and the rationale have no row)
    const none: AiaResult = { ...P, recs: P.recs.filter((x) => x.action === 'Retain').map((x) => ({ ...x, destinations: [] })) };
    assert.deepEqual([c40PairRows(none, 'crore').length, c40RationaleRows(none, 'crore').length, c40NaRows(none, 'crore').length], [0, 0, 0]);
    const draw = (p: AiaResult) => c40Renderer(p, 'crore', cambria)(new lib.PptxGenJS() as unknown as PptxPresentation, { id: 'C-40' } as never, { logo: null, previewMarker: null });
    assert.equal(draw(none).pages, 1);
    assert.throws(() => draw({ ...P, recs: [] }), /C-40: the AI Analyst has no draft/);
  });

  test('a Review Only deck and workbook carry nothing of the AI Analyst, byte for byte as without it', async () => {
    const make = async (withAi: boolean) => {
      const w = nodeWiring();
      if (!withAi) delete (w as { aiAnalystRefs?: unknown }).aiAnalystRefs;
      const store = familyA(w);
      assert.equal(store.get().aiAnalyst?.ok ?? false, withAi);
      tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
      const out = await store.exportFrameDeck({ kind: 'full' });
      assert.ok(out.kind === 'deck' && !out.slideIds.includes('C-40'));
      const deck = w.last.pptx!.bytes;
      await store.exportWorkbook();
      return { deck, book: w.last.xlsx!.bytes };
    };
    const a = await make(true), b = await make(false);
    assert.ok(Buffer.from(a.deck).equals(Buffer.from(b.deck)), 'the Review Only deck');
    assert.ok(Buffer.from(a.book).equals(Buffer.from(b.book)), 'the Review Only workbook');
    assert.ok(!readXlsx(a.book).sheets.some((s) => s.name === AI_ANALYST_SHEET));
  });
});

describe('W-178: the AI Analyst sheet', () => {
  test('in a With Rebalancing workbook, cell for cell the view-model\'s rows', async () => {
    const { book, store } = await rb();
    const table = sheetTable(sheetByName(readXlsx(book), AI_ANALYST_SHEET));
    const want = aiaSheetRows(store.get().aiAnalyst!, 'crore');
    assert.deepEqual(table[0], want[0]);
    want.slice(1).forEach((row, i) => {
      const got = table[i + 1] ?? [];
      row.forEach((c, j) => assert.deepEqual(got[j] === undefined ? null : got[j], c === '' || c === undefined ? null : c, `row ${i + 2} column ${j + 1}`));
    });
  });
});

describe('V-185 fix round: the badge and the client-scope workbook', () => {
  test('M8: applied without a pack, then the pack is loaded: the draft is another one, and the badge no longer says Applied', async () => {
    const { appliedOf } = await loadTsx('app/src/ui/sections/s6-ai-analyst.tsx') as { appliedOf: (s: unknown, p: number | null) => { text: string; warn: boolean } | null };
    let pack: ReturnType<typeof liveRanksPack> | null = null;
    const store = await familyAWithPack(nodeWiring(), () => pack);
    const before = store.get().aiAnalyst!;
    store.applyAiDraft();
    assert.deepEqual(appliedOf(store.get(), null), { text: AIA.applied, warn: false });
    pack = liveRanksPack();
    await store.screenerRefresh();
    assert.notEqual(store.get().aiAnalyst, before, 'the draft is computed again with the pack');
    assert.equal(appliedOf(store.get(), null), null);
    assert.equal(store.get().aiaApplied, null);
  });

  test('M9: a workbook of one client\'s scope carries no AI Analyst sheet (the draft is the family\'s)', async () => {
    const w = nodeWiring();
    const store = await familyAWithPack(w);
    store.applyAiDraft();
    store.dispatch({ type: 'plan-cash', on: true });
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    store.dispatch({ type: 'scope-picked', key: `client:${store.get().review!.clients[0]!.id}` });
    await store.exportWorkbook();
    assert.ok(!readXlsx(w.last.xlsx!.bytes).sheets.some((s) => s.name === AI_ANALYST_SHEET));
    store.dispatch({ type: 'scope-picked', key: 'family' });
    await store.exportWorkbook();
    assert.ok(readXlsx(w.last.xlsx!.bytes).sheets.some((s) => s.name === AI_ANALYST_SHEET), 'the family\'s workbook has it');
  });
});
