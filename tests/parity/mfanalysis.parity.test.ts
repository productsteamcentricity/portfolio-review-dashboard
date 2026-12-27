// covers: U-30 E-12 KI-053
// Parity of section 5's MF Analysis (app/src/engine/mf-analysis.ts, views/mfa-vm.ts) with the live page's own
// renderMFAnalysis (11_app_ui.js, run headless by legacy-ui.ts on the legacy computeReview model), on the synthetic books:
// tools/make-sample-base.js's two families and their variants, the synthetic book, and an MF Analysis book of its own (a
// fund held twice, a fund launched under five years ago, a fund not in the risk file, a category-less fund, a hybrid fund,
// a fund with no market value, a category with two benchmarks). Every printed cell (text and green or red), each category
// line, the universe tooltips, the five tiles, the age-gate line and each rationale window (as the live HTML) are
// compared; every difference must match an entry of tests/parity/mfanalysis-ledger.json and every entry must be used.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { BookRow, Fixture } from '../fixtures/make-books.ts';
import { bookBytes, loadLegacyHost, sampleFixtures, syntheticFixtures } from '../fixtures/make-books.ts';
import { legacyMfa, legacyModel } from './legacy-ui.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { formerNamesOf, mfAnalysis, type MfBenchTable, type MfRiskTable, type InceptionTable, type MfaInput, type Paragraph } from '../../app/src/engine/mf-analysis.ts';
import { buildMfaVM } from '../../app/src/views/mfa-vm.ts';

type Entry = { id: string; run: string; kind: string; field: string; /** The labels it covers (left out: all). */ label?: string; legacy: unknown; new: unknown; class: string; reference: string; description: string };
const ledger = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'mfanalysis-ledger.json'), 'utf8')) as { schema: string; entries: Entry[] };

type Diff = { run: string; kind: string; field: string; label: string; legacy: unknown; new: unknown };
const diffs: Diff[] = [];
let runs = 0;
let cells = 0;
let fundsCompared = 0;
/** CR-0044: what each side calls a fund no average of active funds is for. */
const passiveWords = new Set<string>();

const row = (o: Partial<BookRow> & Pick<BookRow, 'name' | 'cat' | 'asset' | 'product' | 'mv'>, i: number): BookRow => ({
  client: 'Sample Client A', folio: `MFA-${i}`, amc: '', dist: 'Centricity', units: null, invested: o.mv * 0.8, xirr: 8, bmxirr: 8, days: 400, purchase: [2024, 1, 15], ...o,
});
/** The MF Analysis cases: each a rule of renderMFAnalysis the sample books may not reach. */
const MFA_BOOK: BookRow[] = [
  row({ name: 'Parag Parikh Flexi Cap Fund-Reg(G)', cat: 'Flexi Cap Fund', asset: 'Equity', product: 'Mutual Funds', mv: 9000000 }, 1),
  row({ name: 'Parag Parikh Flexi Cap Fund-Reg(G)', cat: 'Flexi Cap Fund', asset: 'Equity', product: 'Mutual Funds', client: 'Sample Client B', mv: 4000000 }, 2),
  row({ name: 'ICICI Pru Bluechip Fund(G)', cat: 'Large Cap Fund', asset: 'Equity', product: 'Mutual Funds', mv: 7000000 }, 3),
  row({ name: 'Nippon India Small Cap Fund(G)', cat: '', asset: 'Equity', product: 'MF', mv: 3000000 }, 4),
  row({ name: 'Sample Unknown Equity Opportunities Fund', cat: 'Thematic Fund', asset: 'Equity', product: 'Mutual Funds', mv: 1000000 }, 5),
  row({ name: 'HDFC Balanced Advantage Fund(G)', cat: 'Balanced Advantage', asset: 'Equity', product: 'Mutual Funds', mv: 2000000 }, 6),
  row({ name: 'Motilal Oswal Midcap Fund-Reg(G)', cat: 'Mid Cap Fund', asset: 'Equity', product: 'Mutual Funds', mv: 0 }, 7),
  row({ name: 'Bandhan Nifty 50 Index Fund-Reg(G)', cat: 'Index Fund / ETF', asset: 'Equity', product: 'Mutual Funds', mv: 1500000 }, 8),
  row({ name: 'Quantum Nifty 50 ETF FOF-Reg(G)', cat: 'Index Funds', asset: 'Equity', product: 'Mutual Funds', mv: 1700000 }, 9), // CR-0044
];

const strip = (s: string): string => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim();
type LCell = { text: string; tone: string | null; title: string | null };
type LTable = { head: string; sub: string; rows: Array<{ kind: string; cells: LCell[] }> };
/** The live tab's HTML read back: its tiles, its age line, and per category its header and rows. */
function readLive(html: string): { kpis: string[]; age: string | null; tables: LTable[] } {
  const kpis = [...html.matchAll(/<div class="mfa-kpi"><div class="v">(.*?)<\/div><div class="l">(.*?)<\/div><\/div>/g)].map((m) => `${m[2]}=${m[1]}`);
  const ageM = /font-style:italic;margin:2px 0 10px;">(.*?)<\/div>/.exec(html);
  const tables: LTable[] = [];
  for (const m of html.matchAll(/<div class="mfa-ch">(.*?)<span>(.*?)<\/span><\/div><table class="mft">.*?<tbody>(.*?)<\/tbody><\/table>/g)) {
    const rows = [...(m[3] as string).matchAll(/<tr class="(ur|br|fr)">(.*?)<\/tr>/g)].map((r) => ({
      kind: r[1] as string,
      cells: [...(r[2] as string).matchAll(/<td([^>]*)>(.*?)<\/td>/g)].map((c) => ({
        text: strip(c[2] as string), tone: /<span class="([gr])">/.exec(c[2] as string)?.[1] ?? null, title: /title="([^"]*)"/.exec(c[1] as string)?.[1] ?? null,
      })),
    }));
    tables.push({ head: strip(m[1] as string), sub: strip(m[2] as string), rows });
  }
  return { kpis, age: ageM ? strip(ageM[1] as string) : null, tables };
}

const COLOUR: Record<string, string> = { strong: '#1b5e20', positive: '#2E7D32', mixed: '#e65100', weak: '#7f0f0f', none: '#000' };
/** The new rationale written as the live page writes its window body. */
function asLiveHtml(ps: readonly Paragraph[]): string {
  return ps.map((p) => `<p><u><b>${p.heading.replace(/&/g, '&amp;')}</b></u><br>${p.runs.map((r) => (r.tone ? `<b style="color:${COLOUR[r.tone]};">${r.text}</b>` : r.bold ? `<b>${r.text}</b>` : r.text)).join('')}</p>`).join('');
}

/** The live words with two clauses read by their own figures: "more defensively" is left out of a sentence that says the fund is
 * more sensitive than its peers, and an information ratio at or below zero is not called outperformance. */
function asWritten(html: string): string {
  return html
    .replace(/(the fund is more sensitive to benchmark movements than its category peers), behaving more defensively in volatile markets\./, '$1.')
    .replace(/(The information ratio of <b>(-[\d.]+|0\.00)<\/b> is above the universe average of [-\d.]+), reflecting consistent active outperformance per unit of active risk\./, '$1, though it is not positive, so no active outperformance is shown.');
}

function compareRun(run: string, model: any, host: ReturnType<typeof loadLegacyHost>, holdings: Parameters<typeof mfAnalysis>[0]['holdings']): void {
  runs++;
  const L = legacyMfa(host, model);
  const dd = model.meta.dataDates as Record<string, string>;
  const N = mfAnalysis({ holdings, risk: refdataBlock('MF_RISK') as MfRiskTable, benchmarks: refdataBlock('MF_BENCHMARKS') as MfBenchTable, benchRet: refdataBlock('BENCH_RET') as MfaInput['benchRet'], inception: refdataBlock('MF_PERF') as InceptionTable, riskDate: dd.risk || dd.performance || model.meta.asOnDate, formerNames: formerNamesOf(JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'fund-aliases.json'), 'utf8'))) });
  const vm = buildMfaVM(N, { unit: model.unit.code === 'L' ? 'lakh' : 'crore', asOn: model.meta.asOnDate });
  const push = (kind: string, field: string, label: string, legacy: unknown, n: unknown): void => { diffs.push({ run, kind, field, label, legacy, new: n }); };
  if (!vm.present) {
    if (!L.html.includes('No Equity Mutual Fund rows found.')) push('tab', 'presence', '*', true, false);
    return;
  }
  const live = readLive(L.html);
  if (live.tables.length === 0) { push('tab', 'presence', '*', false, true); return; }
  const nk = vm.kpis.map((k) => `${k.label}=${k.text}`);
  live.kpis.forEach((t, i) => { if (t !== nk[i]) push('kpi', 'text', String(i), t, nk[i]); });
  const nAge = vm.notes.find((x) => / launched less than 5 years ago| whose age could not be resolved/.test(x)) ?? null;
  if (live.age !== nAge) push('age', 'line', '*', live.age, nAge);
  const nTables = vm.categories;
  if (live.tables.map((t) => t.head).join('|') !== nTables.map((t) => t.title).join('|')) push('category', 'order', '*', live.tables.map((t) => t.head), nTables.map((t) => t.title));
  for (const lt of live.tables) {
    const nt = nTables.find((t) => t.title === lt.head);
    if (!nt) { push('category', 'presence', lt.head, true, false); continue; }
    if (lt.sub !== nt.sub) push('category', 'sub', lt.head, lt.sub, nt.sub);
    const newRows = [
      { kind: 'ur', name: `${nt.universe.label} ${nt.universe.count}`, cells: nt.universe.cells },
      ...nt.benchmarks.map((b) => ({ kind: 'br', name: `BM${b.key}`, cells: b.cells })),
      ...nt.funds.map((f) => ({ kind: 'fr', name: f.name, cells: f.cells })),
    ];
    if (lt.rows.length !== newRows.length) push('category', 'rows', lt.head, lt.rows.map((r) => r.cells[0]?.text), newRows.map((r) => r.name));
    lt.rows.forEach((lr, i) => {
      const nr = newRows[i];
      if (!nr) return;
      if (lr.kind !== nr.kind) { push('row', 'kind', `${lt.head} ${i}`, lr.kind, nr.kind); return; }
      if (lr.cells[0]?.text !== nr.name) push('row', 'name', `${lt.head} ${i}`, lr.cells[0]?.text, nr.name);
      if (lr.kind === 'fr') fundsCompared++;
      // the live row: name, 11 figures, the rationale cell (empty, or its button)
      for (let c = 1; c <= 11; c++) {
        cells++;
        const l = lr.cells[c] as LCell;
        const n = nr.cells[c - 1];
        const label = `${lt.head} ${nr.name} ${c}`;
        if (!n) { push('cell', 'presence', label, l.text, null); continue; }
        if (l.text !== n.text) push('cell', 'text', label, l.text, n.text);
        if ((l.tone ?? null) !== n.tone) push('cell', 'tone', label, l.tone, n.tone);
        if (lr.kind === 'ur' && (l.title ?? '') !== (n.title ?? '')) push('cell', 'title', label, l.title, n.title);
      }
    });
  }
  const lr = Object.values(L.rationale);
  const nr = Object.values(vm.rationale);
  for (const [side, name, html] of [...lr.map((l) => ['live', l.name, l.html] as const), ...nr.map((n) => ['new', n.title, asLiveHtml(n.paragraphs)] as const)]) if (/it is read against its own index/.test(html)) passiveWords.add(`${side} ${name}: ${/<\/b> is (.*?):/.exec(html.slice(html.indexOf('Overall Assessment')))?.[1]}`);
  if (lr.length !== nr.length) push('rationale', 'count', '*', lr.length, nr.length);
  lr.forEach((l, i) => {
    const n = nr[i];
    if (!n) return;
    if (l.name !== n.title) push('rationale', 'name', String(i), l.name, n.title);
    if (`${l.cat} · CMV ${l.cmv}` !== n.sub) push('rationale', 'sub', l.name, `${l.cat} · CMV ${l.cmv}`, n.sub);
    const nh = asLiveHtml(n.paragraphs);
    if (asWritten(l.html) !== nh) push('rationale', 'html', l.name, asWritten(l.html), nh);
  });
  const footer = /<div id="mfa-modal-footer">(.*?)<\/div>/.exec(L.html)?.[1]?.replace(/&amp;/g, '&');
  const nf = Object.values(vm.rationale)[0]?.footer;
  if (nf && footer !== nf) push('rationale', 'footer', '*', footer, nf);
}

before(() => {
  const host = loadLegacyHost();
  const fixtures: Fixture[] = [
    ...sampleFixtures(host).fixtures, ...syntheticFixtures(host.XLSX),
    { id: 'mfa-cases', description: 'the MF Analysis rules the sample books may not reach', bytes: bookBytes(host.XLSX, MFA_BOOK) },
  ];
  const ctx = committedMatchContext();
  for (const f of fixtures) {
    const model = legacyModel(host, f.bytes);
    const loaded = loadBaseFile(f.bytes, `${f.id}.xlsx`, host.XLSX, { now: () => '2026-10-24T00:00:00.000Z', ...(f.answers ? { answers: f.answers } : {}) });
    if (!model || !isLoaded(loaded)) continue;
    const { holdings } = resolveHoldings(loaded.base.holdings, ctx);
    compareRun(f.id, model, host, holdings);
  }
});

function matches(p: unknown, v: unknown): boolean {
  if (p === '*') return true;
  if (p && typeof p === 'object' && Array.isArray((p as { re?: unknown }).re)) return new RegExp(((p as { re: string[] }).re)[0] as string).test(String(v));
  return JSON.stringify(p) === JSON.stringify(v);
}
const entriesFor = (d: Diff): Entry[] => ledger.entries.filter((e) => new RegExp(e.run).test(d.run) && (e.kind === '*' || e.kind === d.kind) && (e.field === '*' || e.field.split('|').includes(d.field)) && (e.label === undefined || d.label.includes(e.label)) && matches(e.legacy, d.legacy) && matches(e.new, d.new));

describe(`MF Analysis parity (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('the runs compared every fund row of every book', () => {
    assert.ok(runs >= 10, `${runs} runs`);
    assert.ok(fundsCompared >= 40, `${fundsCompared} fund rows compared`);
    assert.ok(cells >= 600, `${cells} cells compared`);
  });

  test('a fund of funds that holds an ETF is called one, not an index fund or ETF (CR-0044)', () => {
    for (const s of ['live', 'new']) {
      assert.ok(passiveWords.has(`${s} Quantum Nifty 50 ETF FOF-Reg(G): a fund of funds that holds index funds or ETFs`), [...passiveWords].join('\n'));
      assert.ok(passiveWords.has(`${s} Bandhan Nifty 50 Index Fund-Reg(G): an index fund or ETF`), [...passiveWords].join('\n'));
    }
  });

  test('every difference is classified, and every ledger entry is used', () => {
    assert.equal(ledger.schema, 'parity-ledger-v1');
    const used = new Set<string>();
    const unclassified: string[] = [];
    for (const d of diffs) {
      const es = entriesFor(d);
      if (es.length === 0) unclassified.push(`${d.run} ${d.kind} ${d.field} ${d.label}: legacy=${JSON.stringify(d.legacy)} new=${JSON.stringify(d.new)}`);
      for (const e of es) used.add(e.id);
    }
    assert.deepEqual(unclassified.slice(0, 25), [], `${unclassified.length} unclassified`);
    assert.deepEqual(ledger.entries.map((e) => e.id).filter((id) => !used.has(id)), [], 'unused ledger entries');
  });
});
