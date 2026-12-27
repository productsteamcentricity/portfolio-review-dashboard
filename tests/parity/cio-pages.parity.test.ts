// covers: CR-0020 (ticket W206) the two CIO pages of both dashboards from one engine: same PageText on the parity books, family and client
// covers: CR-0020 (ticket W239) the CIO pages of both dashboards compared on every scope the current page offers (the family and each client) of the parity books and of the folios book
// W-206: the current page's own engine (ENGINE.insights of the patched index.html, run headless through tools/engine-host.js and
// the page's UI script, so its IPS tab and cost section are the page's) and the new dashboard's store, on family-a and sweep-1,
// at family scope and one client's scope. Every line one page prints and the other does not is a recorded difference of a
// figure the two dashboards compute differently (tests/parity/cio-pages-ledger.json); an unrecorded line fails, and so does a
// ledger entry that no longer matches anything.
// W-221 (review V-203 item 7): the ledger lists exact lines (figures pinned) per book and scope; the comparison is in page order
// (a line printed at another place is a difference); for every item both pages print, the evidence panel's figures and cells
// are compared too.
// W-239 (review V-211 finding B): every scope the current page's CIO pages offer (its scope bar: Family Level and each client of
// the book, 11_app_ui.js cioScopeBar), on family-a, sweep-1 and the folios book (a scheme in two folios and another in three,
// tests/parity/both-books.ts foliosBook). The new dashboard's adviser scopes have no counterpart on the current page, whose
// pages are drawn at the family and client scopes only, so they are not compared here.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../helpers/sheetjs.ts';
import { printPage } from '../../app/src/insights/index.ts';
import { legacyFactsOf } from '../../app/src/insights/legacy-adapter.ts';
import { lineDiff, liveScopeModel, liveSide, liveText, newRun, newStore } from './cio-both.ts';

type Entry = { id: string; lines?: Record<string, { live: string[]; new: string[] }>; evidenceOrder?: Record<string, string[]> };
const orderSeen: string[] = [];
const LEDGER = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'cio-pages-ledger.json'), 'utf8')) as { entries: Entry[] };
const used = new Set<string>();
const livePanels = new Map<string, number>();
/** W-221: the allocation rows (percent of the book, one decimal) the new dashboard's IPS table computes on the parity books. */
const E2_KNOWN: Record<string, Record<string, number>> = {
  'family-a|family': { effEq: 75.1, effDebt: 24.9, reit: 0, commodity: 0 },
  'family-a|client:Sample Client A': { effEq: 72.8, effDebt: 27.2, reit: 0, commodity: 0 },
  'sweep-1|family': { effEq: 64.6, effDebt: 27.9, reit: 0, commodity: 4.5 },
  'sweep-1|client:Sample Client A': { effEq: 63.1, effDebt: 36.9, reit: 0, commodity: 0 },
  // W-239: every client, and the folios book (the sample family with a scheme in two folios and another in three)
  'family-a|client:Sample Client B': { effEq: 78, effDebt: 22, reit: 0, commodity: 0 },
  'sweep-1|client:Sample Client B': { effEq: 59.4, effDebt: 14, reit: 0, commodity: 16 },
  'sweep-1|client:Sample Client C': { effEq: 71.7, effDebt: 28.3, reit: 0, commodity: 0 },
  'folios|family': { effEq: 75.8, effDebt: 24.2, reit: 0, commodity: 0 },
  'folios|client:Sample Client A': { effEq: 74.2, effDebt: 25.8, reit: 0, commodity: 0 },
  'folios|client:Sample Client B': { effEq: 78, effDebt: 22, reit: 0, commodity: 0 },
};
const BOOKS = ['family-a', 'sweep-1', 'folios'] as const;
const scopesRun: string[] = [];

for (const id of BOOKS) {
  // one test per book, run in turn: the current page's run leaves its state in the page's globals
  test(`W-206 parity, ${id}: every line printed by one CIO page only is a recorded difference (the family and every client)`, async () => {
    const live = await liveSide(id);
    const store = newStore(id);
    // every scope of the current page's scope bar: the family and each client of the model, the new dashboard's clients
    const clientsLive: string[] = live.model.clients.map((c: { name: string }) => String(c.name));
    assert.deepEqual([...clientsLive].sort(), store.get().review!.clients.map((c) => c.label).sort(), `the clients of ${id}`);
    for (const client of [null, ...clientsLive]) {
      const scope = client === null ? 'family' : `client:${client}`;
      scopesRun.push(`${id}|${scope}`);
      {
        const c = client === null ? null : store.get().review!.clients.find((x) => x.label === client)!;
        const nr = newRun(store, c ? `client:${c.id}` : 'family');
        const nt = [nr.run.text.page1, nr.run.text.page2].map((p) => (p ? printPage(p) : '')).join('\n----\n');
        const lr = liveText(live, id, client), lt = lr.text;
        // round 2: the evidence panel the page draws, for every item, passes the shared lint; its dates are the data's
        const ins = live.g.ENGINE.insights, draw = live.g.__CIO_EVIDENCE_HTML as (ev: unknown) => string;
        assert.equal(typeof draw, 'function', 'the page exposes its evidence renderer');
        const vm = ins.page1(lr.run, { edits: {}, ticks: {} });
        const cells: string[] = [];
        for (const sec of vm.sections) for (const it of sec.items) {
          const html = draw(it.evidence);
          const shown = html.replace(/<[^>]*>/g, '\n').replace(/&amp;/g, '&').replace(/&#39;|&quot;/g, "'").split('\n').map((x) => x.trim()).filter(Boolean);
          cells.push(...shown, it.text);
          for (const f of it.evidence.figures) assert.ok(!/2026-12-21|21 Dec 2026/.test(f.asOf), `no figure is dated the day of the run: ${f.label} ${f.asOf}`);
        }
        const bad = cells.map((c) => ins.lintEvidence(c)).filter(Boolean);
        assert.deepEqual(bad, [], `id-like text in the evidence panels of ${id} (${scope})`);
        // the dates are the page's tables' (DATA_DATES analytics and performance) and the review's valuation date, never the run's
        const dd = (live.g.REFDATA as { DATA_DATES: Record<string, string> }).DATA_DATES;
        const dates = new Set(cells.filter((c) => / as at |^valuation date |^no date in /.test(c)));
        assert.ok(dates.has(`holdings lists as at ${dd.analytics}`), `the holdings lists' date (${[...dates].join(' / ')})`);
        for (const d of dates) assert.ok(new RegExp(`^(holdings lists as at ${dd.analytics}|returns as at (${dd.performance}|${dd.direct})|valuation date \\d{1,2} \\w{3} \\d{4}|no date in the .+)$`).test(d), `a data date: ${d}`);
        livePanels.set(`${id}|${scope}`, cells.length);
        // the bundle the page runs is the source: the same facts give the same text
        const src = legacyFactsOf(live.input(liveScopeModel(live, id, client), client === null ? 'family' : `client:${client}`));
        assert.equal(src.scopeKey, nr.facts.scopeKey, 'the engine scope key is the new dashboard\'s');
        // W-235 (CP-06): the holdings carry the new dashboard reader's ids
        assert.deepEqual(src.holdings.map((h) => h.id).sort(), nr.facts.holdings.map((h) => h.id).sort(), `holding ids on ${id} (${scope})`);
        // W-235: the CIO allocation figures are the same page's IPS rows (its IPS tab, getIPSData, on the scope's model) and the new
        // dashboard's (CIO-E2 deep-equal below)
        const tab = live.input(liveScopeModel(live, id, client), client === null ? 'family' : `client:${client}`).ips!.actuals;
        const rowsOf = (x: typeof src): Array<{ key: string; actual: number | null }> => (x.detail!.ips!.kind === 'value' ? (x.detail!.ips as { v: { rows: Array<{ key: string; actual: number | null }> } }).v.rows : []);
        for (const k of ['effEq', 'effDebt', 'reit', 'commodity']) {
          const mine = rowsOf(src).find((r) => r.key === k)!.actual, theirs = rowsOf(nr.facts).find((r) => r.key === k)!.actual;
          assert.ok(mine !== null && Math.abs(mine - (tab[k] as number) * 100) < 1e-9, `${id} (${scope}) ${k}: CIO ${mine}, the page's IPS tab ${(tab[k] as number) * 100}`);
          assert.ok(theirs !== null && Math.abs(mine - theirs) < 1e-9, `${id} (${scope}) ${k}: CIO ${mine}, the new dashboard's ${theirs}`);
        }
        const d = lineDiff(lt, nt);
        assert.deepEqual(d.moved, [], `lines both pages print in a different order on ${id} (${scope})`);
        // the ledger's exact lines for this book and scope, whole lines with their figures
        const key = `${id}|${scope}`;
        const want = { live: [] as string[], new: [] as string[] };
        for (const e of LEDGER.entries) { const x = e.lines?.[key]; if (!x) continue; used.add(e.id); want.live.push(...x.live); want.new.push(...x.new); }
        const sorted = (xs: string[]): string[] => [...xs].sort();
        assert.deepEqual(sorted(d.onlyLive), sorted(want.live), `the current page's own lines on ${id} (${scope}) are not the ledger's`);
        assert.deepEqual(sorted(d.onlyNew), sorted(want.new), `the new dashboard's own lines on ${id} (${scope}) are not the ledger's`);
        // CR-0040 (CP-07): the high-grade share of the credit, by one rule on the page's own exposure by rating label
        const hgOf = (x: typeof src): number | null => (x.detail!.debt.kind === 'value' ? x.detail!.debt.v.highGradePctOfCredit : null);
        const hgLive = hgOf(lr.run.facts), hgNew = hgOf(nr.facts);
        assert.ok(hgLive !== null && hgNew !== null && Math.abs(hgLive - hgNew) < 1e-9, `the high-grade share of the credit on ${id} (${scope}): ${hgLive} and ${hgNew}`);
        // CR-0040 (CP-04): the equity coverage, gold and silver in neither base
        const covOf = (x: typeof src): number | null => (x.detail!.equity.kind === 'value' ? x.detail!.equity.v.coverage : null);
        const covLive = covOf(lr.run.facts), covNew = covOf(nr.facts);
        assert.ok(covLive !== null && covNew !== null && Math.abs(covLive - covNew) < 1e-9, `the equity coverage on ${id} (${scope}): ${covLive} and ${covNew}`);
        // W-221: an item both pages print has the same evidence: figures (label, value, base) and the panel's cells, ids apart
        const vmNew = ins.page1(nr, { edits: {}, ticks: {} });
        const byText = (v: typeof vm): Map<string, any> => { const m = new Map<string, any>(); for (const s of v.sections) for (const it of s.items) m.set(it.text, it); return m; }; // eslint-disable-line @typescript-eslint/no-explicit-any
        const strip = (x: unknown): string => JSON.stringify(x, (k, v) => (typeof v === 'string' && /^insights\./.test(v) ? '<id>' : v));
        const L = byText(vm), N = byText(vmNew);
        let shared = 0;
        for (const [t, a] of L) {
          const b = N.get(t); if (!b) continue; shared++;
          const figs = (it: any): string[] => it.evidence.figures.map((f: any) => `${f.label}: ${f.value} (${f.base})`); // eslint-disable-line @typescript-eslint/no-explicit-any
          // the same figures; listed in another order only where the ledger says so (each dashboard lists a check's holdings
          // in the order of its own holding ids)
          assert.deepEqual([...figs(a)].sort(), [...figs(b)].sort(), `the evidence figures of "${t.slice(0, 60)}" on ${id} (${scope})`);
          const cells = (it: any, sorted: boolean): string => strip([sorted ? it.evidence.cells.map((c: unknown) => strip(c)).sort() : it.evidence.cells, it.evidence.fundCells, it.evidence.more, it.evidence.basis]); // eslint-disable-line @typescript-eslint/no-explicit-any
          assert.equal(cells(a, true), cells(b, true), `the evidence cells of "${t.slice(0, 60)}" on ${id} (${scope})`);
          if (JSON.stringify(figs(a)) !== JSON.stringify(figs(b)) || cells(a, false) !== cells(b, false)) orderSeen.push(`${key}: ${t.slice(0, 60)}`);
        }
        assert.ok(shared >= 10, `items printed by both pages on ${id} (${scope}): ${shared}`);
        const orderWant = LEDGER.entries.flatMap((e) => { const x = e.evidenceOrder?.[key]; if (x) used.add(e.id); return x ?? []; });
        assert.deepEqual(orderSeen.filter((x) => x.startsWith(`${key}: `)).map((x) => x.slice(key.length + 2)), orderWant, `evidence figures listed in another order on ${key}`);
        // W-221 (V-203 item 1): the allocation item's figures (CIO-E2 and the CIO-E1 it carries) are the new dashboard's
        const e2 = (run: any): unknown => { const r = run.results.find((x: any) => x.testId === 'CIO-E2'); return r && r.findings ? r.findings[0].figures : null; }; // eslint-disable-line @typescript-eslint/no-explicit-any
        assert.deepEqual(e2(lr.run.run), e2(nr.run), `CIO-E2 figures on ${id} (${scope})`);
        const ka = E2_KNOWN[key];
        const got = e2(lr.run.run) as { rows: Array<{ key: string; pct: number }> } | null;
        assert.ok(got && ka, `CIO-E2 fired on ${key}`);
        assert.deepEqual(Object.fromEntries(got.rows.map((r) => [r.key, Math.round(r.pct * 10) / 10])), ka, `CIO-E2 rows on ${key}`);
        // the pages are the same pages: same titles, same headings in the same order
        const heads = (t: string): string[] => t.split('\n').filter((l) => /^[A-Z][A-Za-z ]+$/.test(l) || /^[A-Z :]+$/.test(l));
        assert.deepEqual(heads(lt), heads(nt));
      }
    }
  });
}

describe('W-206 parity ledger', () => {
  test('the evidence panels were drawn and linted on every scope of every book', () => {
    // family-a: the family and 2 clients; sweep-1: the family and 3; folios: the family and 2
    assert.deepEqual(scopesRun.length, 10, scopesRun.join(' / '));
    assert.equal([...livePanels.values()].filter((n) => n > 0).length, scopesRun.length);
  });
  test('every entry still names a difference', () => {
    const stale = LEDGER.entries.map((e) => e.id).filter((x) => !used.has(x));
    assert.deepEqual(stale, []);
  });
});
