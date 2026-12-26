// The eight representative books (tests/fixtures/cio-representative-books.ts), each through the observation logic shown
// today and through the new insight engine, quoted exactly as generated (the owner's section 21: "visible in the actual
// generated output"). Test code only; synthetic books.
//
//   BEFORE, the live page: its engine (tools/engine-host.js, as the regression tests run it) computeReview's
//     model.observations (the Observations tab and slide: current portfolio and SWOT), and the deck's four insight
//     sentences (tests/parity/insights-compare.ts liveInsights, the live rules word for word).
//   BEFORE, the new dashboard without the CIO engine: section 3's observation cards (app/src/observations through the real
//     store: deck-picker-vm deckObservationsOf), as the screen and the Observations sheet give them.
//   Each book is reviewed under the IPS profile its case names (section 2's profile picker), as an analyst would set it.
//   AFTER: the new engine through the same store (views/cio-pages-vm.ts: insights run-all, select, pages and the language
//     layer): every finding (test id, evidence class, materiality) and the text of pages 1 and 2 (printPage).
//
//   node tests/parity/cio-before-after.ts --out <folder>    writes before-after.json and one text file a book
//
// The output is deterministic: the same books give the same bytes (no clock; the Node wiring's fixed date).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REP_CASES, type RepCase } from '../fixtures/cio-representative-books.ts';
import { bookBytes, loadLegacyHost, type LegacyHost } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { FILE_BLOCK_TEXT, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { liveInsights, type Sentences } from './insights-compare.ts';
import { createStore, cioRunOfState, deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import { sameNameAsEmbedded } from '../../app/src/views/client-upload-report.ts';
import { deckObservationsOf } from '../../app/src/views/deck-picker-vm.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { printPage } from '../../app/src/insights/index.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import type { InsightRun } from '../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { IpsKey } from '../../app/src/engine/ips.ts'; // W-241

export const AS_ON = { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number };
const FAMILY = 'Sample Family';

export type FindingLine = { id: string; testId: string; evidenceClass: string; materiality: number; material: boolean; severity: string; valueCr: number; sharePct: number; children: string[] };
export type CaseOutput = {
  id: string; title: string;
  before: {
    live: { currentPortfolio: Record<string, string[]>; swot: Record<string, string[]>; deck: Sentences };
    next: { cards: Array<{ ruleId: string; text: string }>; why: string | null };
  };
  after: {
    why: string | null;
    /** The engine's ranking: material findings of class high or moderate, merged, by materiality. */
    ranked: FindingLine[]; supporting: FindingLine[]; toConfirm: FindingLine[];
    notEvaluated: Array<{ testId: string; reason: string }>;
    /** The first item page 1 prints under "Needs attention" (its test id). */
    page1First: string | null;
    page1: string | null; page2: string | null;
  };
};

const lineOf = (f: InsightFinding): FindingLine => ({
  id: f.id, testId: f.testId, evidenceClass: f.evidenceClass, materiality: f.materiality, material: f.material, severity: f.severity,
  valueCr: f.affectedValueCr, sharePct: Math.round(f.affectedShare * 10000) / 100, children: (f.children ?? []).map((c) => c.testId),
});

/** The live page's model of the book, as the page computes it on load. */
function liveModelOf(host: LegacyHost, bytes: Uint8Array): any {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const sh = wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]];
  const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
  return host.E.computeReview(rows, host.REF, { familyName: FAMILY, asOnDate: AS_ON.text });
}

/** The Node wiring with the client-upload hooks (the direct-bonds file), composed as ui/wiring.ts composes them. */
function uploadWiring(): NodeWiring {
  const w = nodeWiring();
  const xlsx = loadSheetJS() as unknown as ClientSheetJS;
  return {
    ...w,
    loadSoa: (b, f) => loadSoaLookthrough(b, f, xlsx),
    loadBonds: (b, f) => loadBonds(b, f, xlsx),
    clientUploadsMerge: (u) => {
      const embedded = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT)!;
      const { sources: _s, ...meta } = withClientUploads(embedded, u.soa, u.bonds, uploadDateOf(u), u.bondsDate ?? null);
      return { ...meta, sameName: sameNameAsEmbedded(meta.added, embedded) };
    },
    lookthrough: (review, overrides, uploads) => {
      if (!uploads) return w.lookthrough!(review, overrides);
      const sources = withClientUploads(lookthroughSourcesFrom(overrides, FILE_BLOCK_TEXT)!, uploads.soa, uploads.bonds, uploadDateOf(uploads), uploads.bondsDate ?? null).sources;
      return lookthroughForReview(review, buildLookthroughContext(sources, committedMatchContext(overrides)), { ratingMap: ratingMapForLookthrough(FILE_BLOCK_TEXT), amcCapPct: AMC_CAP_PCT });
    },
  };
}

function sheetBytes(rows: unknown[][]): Uint8Array {
  const X = loadSheetJS() as any;
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), 'Bonds');
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}

/** The page's embedded data blocks from the committed files they are built from (tests/parity/both-new.ts withPageBlocks). */
function withPageBlocks<T>(run: () => T): T {
  const g = globalThis as unknown as { document?: unknown };
  const keep = g.document;
  g.document = { getElementById: (id: string) => { const t = /^refdata-/.test(id) ? FILE_BLOCK_TEXT(id) : null; return t === null ? null : { textContent: t }; } };
  try { return run(); } finally { if (keep === undefined) delete g.document; else g.document = keep; }
}

/** The new dashboard's store on the book, Review Only, family scope. */
export function storeOf(c: RepCase, bytes: Uint8Array): Store {
  const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${c.id}.xlsx`, bytes });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  if (store.get().upload.stage !== 'review') throw new Error(`${c.id}: the base file was not accepted: ${JSON.stringify(store.get().upload.error)}`);
  store.dispatch({ type: 'as-on', day: AS_ON.day });
  store.dispatch({ type: 'family-label', label: FAMILY });
  store.dispatch({ type: 'ips-profile', profile: c.ipsProfile });
  // W-241: the analyst's own bands, as section 2's Adjust sets them (after the profile: a change of profile resets them)
  for (const [key, band] of Object.entries(c.ipsOverrides ?? {})) store.dispatch({ type: 'ips-limit', key: key as IpsKey, band: band! });
  if (c.bonds) {
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: `${c.id}-bonds.xlsx`, bytes: sheetBytes(c.bonds) });
    store.dispatch({ type: 'client-upload-date', day: AS_ON.day });
  }
  acknowledgeAllCatalogue(store);
  return store;
}

let host: LegacyHost | null = null;

/** One book, before and after. */
export function beforeAfter(c: RepCase): CaseOutput & { run: InsightRun | null } {
  const bytes = bookBytes(loadSheetJS(), c.book);
  host ??= loadLegacyHost();
  const model = liveModelOf(host, bytes);
  const obs = model.observations ?? { currentPortfolio: {}, swot: {} };
  return withPageBlocks(() => {
    const store = storeOf(c, bytes);
    const inp = deckInputsOf(store.get())!;
    const o = deckObservationsOf(inp, 'family');
    const cards = 'why' in o ? [] : o.vm.groups.flatMap((g) => g.items).concat(o.vm.qualifiers).flatMap((k) => (k.text === null ? [] : [{ ruleId: k.ruleId, text: k.text }]));
    const cio = cioRunOfState(store.get());
    const run = cio && 'run' in cio ? cio.run : null;
    const sel = run?.selection;
    return {
      id: c.id, title: c.title,
      before: { live: { currentPortfolio: obs.currentPortfolio, swot: obs.swot, deck: liveInsights(model) }, next: { cards, why: 'why' in o ? o.why : null } },
      after: {
        why: cio && 'why' in cio ? cio.why : cio === null ? 'no run' : null,
        ranked: sel?.ranked.map(lineOf) ?? [], supporting: sel?.supporting.map(lineOf) ?? [], toConfirm: sel?.toConfirm.map(lineOf) ?? [],
        notEvaluated: sel?.notEvaluated.map((n) => ({ testId: n.testId, reason: n.reason })) ?? [],
        page1First: run?.page1?.attention[0]?.testId ?? null,
        page1: run?.text.page1 ? printPage(run.text.page1) : null, page2: run?.text.page2 ? printPage(run.text.page2) : null,
      },
      run,
    };
  });
}

/** W-223: the CIO run of a book in the family scope and in every client scope the look-through gives (scope key, run). */
export function scopeRunsOf(c: RepCase): Array<{ scope: string; run: InsightRun; facts: PortfolioFacts }> {
  const bytes = bookBytes(loadSheetJS(), c.book);
  return withPageBlocks(() => {
    const store = storeOf(c, bytes);
    const keys = (store.get().lookthrough.result?.scopes ?? []).map((s) => s.basis.key);
    const out: Array<{ scope: string; run: InsightRun; facts: PortfolioFacts }> = [];
    const first = cioRunOfState(store.get());
    if (first && 'run' in first) out.push({ scope: 'family', run: first.run, facts: first.facts });
    for (const k of keys.filter((x) => x.startsWith('client:'))) {
      store.dispatch({ type: 'scope-picked', key: k });
      const r = cioRunOfState(store.get());
      if (r && 'run' in r) out.push({ scope: k, run: r.run, facts: r.facts });
    }
    return out;
  });
}

/** A book's before and after as plain text, every generated sentence as generated. */
export function caseText(o: CaseOutput): string {
  const out: string[] = [`${o.id}: ${o.title}`, '', 'BEFORE (live page, Observations: current portfolio)'];
  for (const [k, v] of Object.entries(o.before.live.currentPortfolio)) for (const s of v) out.push(`  [${k}] ${s}`);
  out.push('', 'BEFORE (live page, Observations: SWOT)');
  for (const [k, v] of Object.entries(o.before.live.swot)) for (const s of v) out.push(`  [${k}] ${s}`);
  out.push('', 'BEFORE (live deck, insight sentences)');
  for (const [k, v] of Object.entries(o.before.live.deck)) if (v !== null) out.push(`  [${k}] ${v}`);
  out.push('', 'BEFORE (new dashboard, section 3 observation cards)');
  if (o.before.next.why) out.push(`  (none: ${o.before.next.why})`);
  for (const c of o.before.next.cards) out.push(`  [${c.ruleId}] ${c.text}`);
  out.push('', 'AFTER (new engine: findings, ranked)');
  if (o.after.why) out.push(`  (no run: ${o.after.why})`);
  const fl = (f: FindingLine): string => `  ${f.testId} ${f.evidenceClass} materiality ${f.materiality} value Rs ${f.valueCr} Cr (${f.sharePct}%)${f.children.length ? ` merged: ${f.children.join(' ')}` : ''}`;
  for (const f of o.after.ranked) out.push(fl(f));
  out.push('', 'AFTER (supporting, below the floors)');
  for (const f of o.after.supporting) out.push(fl(f));
  out.push('', 'AFTER (to confirm)');
  for (const f of o.after.toConfirm) out.push(fl(f));
  out.push('', 'AFTER (not evaluated)');
  for (const n of o.after.notEvaluated) out.push(`  ${n.testId}: ${n.reason}`);
  out.push('', 'AFTER (page 1)', o.after.page1 ?? '(not drawn)', 'AFTER (page 2)', o.after.page2 ?? '(not drawn)');
  return out.join('\n') + '\n';
}

function main(argv: readonly string[]): void {
  const i = argv.indexOf('--out');
  const dir = i < 0 ? undefined : argv[i + 1];
  if (!dir) throw new Error('give --out <folder>, outside the repository');
  fs.mkdirSync(dir, { recursive: true });
  const all: CaseOutput[] = [];
  for (const mk of REP_CASES) {
    const { run: _r, ...o } = beforeAfter(mk());
    all.push(o);
    fs.writeFileSync(path.join(dir, `${o.id}.txt`), caseText(o));
    console.log(`${o.id}: top ${o.after.ranked[0]?.testId ?? 'none'}, page 1 first ${o.after.page1First ?? 'none'}, ${o.after.ranked.length} ranked, ${o.before.next.cards.length} section 3 cards`);
  }
  fs.writeFileSync(path.join(dir, 'before-after.json'), JSON.stringify(all, null, 1) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
