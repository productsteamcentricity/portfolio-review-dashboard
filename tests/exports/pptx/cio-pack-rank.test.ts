// covers: CR-0020 D-026 D-029 KI-001 CIO pages no Screener rank, a pack loaded through the store
// W-205 (V-192): a pack-like MF Screener data pack, offered and accepted through the store's own Screener port (the path
// the page takes), gives every listed scheme a rank in category; the rank reaches the CIO facts (the reading inputs) and
// then no rank figure reaches any text of either CIO page on screen (the rendered section 3 and page 2), the view-models,
// the slides of the full deck (slide XML and notes), the deck's file name, the workbook (every cell, sheet name, defined
// name, the Audit Log; W-205 round 3) or anything written to the console.
// Rank and count are unusual numbers (rank 913 of 977) so that a leak is found by the figure itself. Synthetic book only.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { cioRunOfState, cioStateOf, createStore, type AppState, type Store } from '../../../app/src/ui/store.ts';
import type { ScreenerPort } from '../../../app/src/ui/wiring.ts';
import { createScreenerStore, memoryBackend } from '../../../app/src/services/screener-store.ts';
import { currentPackOf, packCodesByName } from '../../../app/src/data/performance-sources.ts';
import { sha256Hex } from '../../../app/src/services/sha256.ts';
import { fixedClock } from '../../../app/src/services/clock.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import { cioPage1VM, cioPage2VM, type CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { FILE_BLOCK_TEXT, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { embeddedDay } from '../../helpers/embedded-dates.ts';
import { bookById } from '../../parity/both-books.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { readXlsx } from '../../helpers/xlsx-read.ts';
import { SHEETS } from '../../../app/src/exports/xlsx/sheet-names.ts';
import { lib } from './sheet-deck.ts';

const RANK = 913;
const OF = 977;
const LEAK = new RegExp(`\\b(${RANK}|${OF})\\b|\\brank(ed)?\\b`, 'i');

/** The page reads the reference blocks from its own document; in Node the store's reader is given the files'. */
function withBlocks<T>(fn: () => T): T {
  const g = globalThis as { document?: unknown };
  const had = 'document' in g;
  const prev = g.document;
  g.document = { getElementById: (id: string) => { const t = FILE_BLOCK_TEXT(id); return t === null ? null : { textContent: t }; } };
  try { return fn(); } finally { if (had) g.document = prev; else delete g.document; }
}

function packOf(): AcceptedPack {
  const codes = [...new Set(Object.values(withBlocks(() => packCodesByName().codesByName)))];
  const day = embeddedDay('MF_PERF');
  const records = codes.map((c) => ({
    scheme_code: Number(c), centricity_category: 'Flexi Cap', centricity_rank_in_category: RANK, rank_of_count: OF,
    centricity_score_status: 'scored', returns: { return_1y_pct: 10, return_3y_pct: 12, return_5y_pct: null, returns_as_on_date: day },
  }));
  const bytes = new TextEncoder().encode(JSON.stringify({ records }));
  return {
    summary: { sha256: sha256Hex(new TextEncoder().encode('w205-rank')), fileName: 'synthetic_pack.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: '2026-11-15',
      exporterVersion: null, counts: { 'funds.json': records.length }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: day }, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: records.length }],
    validationReport: null,
  } as unknown as AcceptedPack;
}

function ran(r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> {
  assert.ok(r && !('why' in r), JSON.stringify(r));
  return r as Extract<CioRun, { run: unknown }>;
}

describe('no Screener rank: a pack loaded through the store reaches the readings and never a text, a slide, a file name or a log', () => {
  test('sweep-1 with the pack: facts carry the rank; screens, view-models, the full deck and the console carry none', async () => {
    const logged: string[] = [];
    const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info };
    for (const k of ['log', 'warn', 'error', 'info'] as const) console[k] = (...a: unknown[]) => { logged.push(a.map(String).join(' ')); };
    try {
      await withBlocks(async () => {
        const packs = createScreenerStore(memoryBackend(), { now: fixedClock('2026-12-07T10:00:00Z'), sha256: sha256Hex });
        const pack = packOf();
        const port: ScreenerPort = {
          intake: async () => { await packs.offer(pack); return { status: 'stored' } as never; },
          state: () => packs.state(), removeCurrent: () => packs.removeCurrent(), currentPack: () => currentPackOf(packs),
        };
        const wiring = nodeWiring();
        const store: Store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [], screener: port });
        await store.screenerPick(pack.summary.fileName, new Uint8Array(1));
        const b = bookById('sweep-1');
        store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
        store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
        store.dispatch({ type: 'as-on', day: b.asOn.day });
        acknowledgeAllCatalogue(store, { earlierCards: false });
        const s: AppState = store.get();
        const r = ran(cioRunOfState(s));
        // the rank reached the facts: the test is not vacuous
        const ranked = r.facts.funds.filter((f) => { const k = (f.reading as { rank?: { kind: string; v?: { rank: number } } }).rank; return k?.kind === 'value' && k.v?.rank === RANK; });
        assert.ok(ranked.length > 0, 'at least one fund of the book carries the pack\'s rank in its facts');
        // the engine's page text and the view-models
        for (const pg of [r.run.text.page1, r.run.text.page2]) for (const sec of pg?.sections ?? []) for (const it of sec.items) assert.doesNotMatch(it.text, LEAK, it.text);
        const vm1 = cioPage1VM(r, cioStateOf(s))!;
        for (const sec of vm1.sections) for (const it of sec.items) {
          assert.doesNotMatch(it.text, LEAK);
          for (const f of it.evidence.figures) assert.doesNotMatch(`${f.metric} ${String((f as { value?: unknown }).value ?? '')}`, LEAK);
        }
        const vm2 = cioPage2VM(r)!;
        assert.doesNotMatch(JSON.stringify(vm2), new RegExp(`\\b(${RANK}|${OF})\\b`));
        // the screen: section 3 and page 2 rendered
        const S3 = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx')))['S3Observations'] as never;
        assert.doesNotMatch(render(h(S3, { store, state: s })).text, LEAK);
        const P2 = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-page2.tsx')))['CioPage2'] as never;
        if (vm2.mode === 'page') assert.doesNotMatch(render(h(P2, { vm: vm2, matrix: null, scopeLabel: 'Family' })).text, new RegExp(`\\b(${RANK}|${OF})\\b`));
        // the full deck: every slide's XML and notes, and its file name
        tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
        const out = await store.exportFrameDeck({ kind: 'full' });
        assert.ok(out.kind === 'deck', JSON.stringify(out));
        if (out.kind !== 'deck') return;
        assert.ok(out.slideIds.includes('C-44') && out.slideIds.includes('C-45'));
        assert.doesNotMatch(out.result.fileName, LEAK);
        // W-205 round 3: the workbook with the pack loaded: no rank figure in any cell, sheet name, defined name or the
        // Audit Log; the two CIO sheets carry no rank or score word
        await store.exportWorkbook();
        const wb = readXlsx(wiring.last.xlsx!.bytes);
        const FIG = new RegExp(`\\b(${RANK}|${OF})\\b`);
        assert.ok(wb.sheets.some((x) => x.name === SHEETS.cioPage1) && wb.sheets.some((x) => x.name === SHEETS.cioPage2));
        for (const sh of wb.sheets) {
          assert.doesNotMatch(sh.name, /rank|score/i);
          for (const c of sh.cells.values()) {
            if (typeof c.v === 'number') assert.ok(c.v !== RANK && c.v !== OF, `${sh.name} ${c.ref}`);
            if (typeof c.v === 'string') {
              assert.doesNotMatch(c.v, FIG, `${sh.name} ${c.ref}`);
              if ([SHEETS.cioPage1, SHEETS.cioPage2, SHEETS.audit].includes(sh.name as never)) assert.doesNotMatch(c.v, /\brank(ed|s)?\b|\bscore\b/i, `${sh.name} ${c.ref}`);
            }
          }
        }
        for (const d of wb.definedNames) assert.doesNotMatch(`${d.name} ${d.ref}`, /rank|score/i);
        assert.doesNotMatch(wiring.last.xlsx!.fileName, LEAK);
        const inv = await slideInventory(wiring.last.pptx!.bytes, lib.JSZip);
        assert.ok(inv.slides.length > 0);
        for (const sl of inv.slides) assert.doesNotMatch(`${sl.xml} ${sl.notes}`, new RegExp(`\\b(${RANK}|${OF})\\b`), 'a slide or its notes');
      });
    } finally {
      Object.assign(console, orig);
    }
    for (const l of logged) assert.doesNotMatch(l, new RegExp(`\\b(${RANK}|${OF})\\b`), l);
  });
});
