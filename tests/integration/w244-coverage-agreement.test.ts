// covers: CR-0020 CIO-H2C CIO-B1 CIO-B3 insights stage 3 page 15 coverage, the same reading stated alike on every page
// W-244 (review V-215 follow-up F1): wherever two of the ten CIO pages state the coverage of the same reading, the figures
// agree or each names its own base. Through the real store on the two parity books and the eight representative books
// (synthetic), every scope the look-through gives, every text of the ten pages' view-models (evidence panels included).
// The pairs, and what each must satisfy:
//   cost: the Data and methodology page's cost row (its table, and its sentence when cost reads least) against the cost
//     page and page 1 (CIO-H2C, the IPS Portfolio Cost row): the row reads the amount the cost pages print as priced at
//     disclosed ratios ("Disclosed ratios on Rs X", "disclosed ratios, on Rs X") and leaves unread the amount they print as
//     funds with no ratio counted at nil; its base is those two together. Known answer, sweep-1 family: Rs 29.83 Cr read of
//     Rs 30.92 Cr (96.5%), Rs 1.09 Cr not read; a holding whose plan is not stated is read on the plan the cost section
//     prices it at, as the cost pages read it. The discussion page's "the cost above the ceiling covers P of the value concerned" is CIO-H2C's
//     coverage of the whole portfolio (the value with a fee, disclosed or assumed, or none for shares and bonds): another
//     base, named, and the same figure as the finding carries.
//   equity look-through: the methodology row against the look-through page's "Of the Rs X in lines that hold equity, P is
//     looked through ..., and Rs Y is not" and every "on the P of equity looked through" (pages 1 and 2, the stage 2 and 3
//     pages): one figure.
//   debt look-through, ratings, fund returns, own returns, matched to the reference data: no other page states their
//     coverage of the methodology's base (the two patterns below fail the test if such a statement appears without a pair).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const { cioStage2OfState, cioStage3OfState, cioStateOf, cioRunOfState, createStore } = await import('../../app/src/ui/store.ts');
const { cioStage2PageVM, STAGE2_IDS } = await import('../../app/src/views/cio-stage2-vm.ts');
const { cioStage3PageVM } = await import('../../app/src/views/cio-stage3-vm.ts');
const { cioPage1VM, cioPage2VM } = await import('../../app/src/views/cio-pages-vm.ts');
const { coverageOf } = await import('../../app/src/insights/stage3/methodology.ts');
const { share } = await import('../../app/src/insights/language/format.ts');
const { nodeWiring, FILE_BLOCK_TEXT } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { bookById } = await import('../parity/both-books.ts');
const { refdataBlock } = await import('../helpers/legacy-engine.ts');
const { buildStockIndex } = await import('../../app/src/engine/lookthrough/company.ts');
const { REP_CASES } = await import('../fixtures/cio-representative-books.ts');
const { storeOf: repStoreOf } = await import('../parity/cio-before-after.ts');
const { bookBytes } = await import('../fixtures/make-books.ts');
const { loadSheetJS } = await import('../helpers/sheetjs.ts');

type Store = ReturnType<typeof createStore>;
type H2C = import('../../app/src/insights/tests/cio-h2c.ts').H2CFigures;
type Finding = import('../../app/src/insights/finding.ts').InsightFinding;

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS = { erTable: refdataBlock('MF_ER_TABLE') as never, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>, ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never) };

/** The page's embedded data blocks, as the built page carries them (tests/parity/cio-before-after.ts withPageBlocks). */
function withPageBlocks<T>(run: () => T): T {
  const g = globalThis as unknown as { document?: unknown };
  const keep = g.document;
  g.document = { getElementById: (id: string) => { const t = /^refdata-/.test(id) ? FILE_BLOCK_TEXT(id) : null; return t === null ? null : { textContent: t }; } };
  try { return run(); } finally { if (keep === undefined) delete g.document; else g.document = keep; }
}
function parityStore(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}

/** Every text of a view-model (an item's evidence panel is a getter: read too). */
function textsOf(vm: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<object>();
  const walk = (x: unknown): void => {
    if (typeof x === 'string') { out.push(x); return; }
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    // an evidence figure: its label and its printed value, read as one statement
    const o = x as { label?: unknown; value?: unknown };
    if (typeof o.label === 'string' && typeof o.value === 'string') out.push(`${o.label}: ${o.value}`);
    for (const k of Object.keys(x)) walk((x as Record<string, unknown>)[k]);
    if ('evidence' in x && !Object.keys(x).includes('evidence')) walk((x as { evidence: unknown }).evidence);
  };
  walk(vm);
  return [...new Set(out)];
}
const MONEY = String.raw`Rs [\d,]+(?:\.\d+)? (?:Cr|lakh)`;
/** A printed amount in Crore, and the half of its last printed digit. */
function crOf(s: string): { cr: number; tol: number } {
  const m = /^Rs ([\d,]+(?:\.(\d+))?) (Cr|lakh)$/.exec(s);
  assert.ok(m, s);
  const n = Number(m[1]!.replace(/,/g, ''));
  const dp = m[2]?.length ?? 0;
  return m[3] === 'Cr' ? { cr: n, tol: 0.5 * 10 ** -dp + 1e-9 } : { cr: n / 100, tol: (0.5 * 10 ** -dp) / 100 + 1e-9 };
}
const sameMoney = (printed: string, cr: number, what: string): void => {
  const p = crOf(printed);
  assert.ok(Math.abs(p.cr - cr) <= p.tol, `${what}: printed ${printed}, the methodology row ${cr}`);
};

type Seen = { pairs: Map<string, number>; cases: number; scopes: number };
const SEEN: Seen = { pairs: new Map(), cases: 0, scopes: 0 };
const saw = (k: string): void => { SEEN.pairs.set(k, (SEEN.pairs.get(k) ?? 0) + 1); };

/** One scope of one book: the ten pages' texts against the methodology's coverage rows. */
function checkScope(store: Store, where: string): void {
  const s = store.get();
  const st = cioStateOf(s);
  const run = cioRunOfState(s, REFS);
  assert.ok(run && 'run' in run, `${where}: pages 1 and 2 are drawn`);
  const b2 = cioStage2OfState(s, REFS); const b3 = cioStage3OfState(s, REFS);
  assert.ok(b2 && !('why' in b2) && b3 && !('why' in b3), `${where}: the stage 2 and 3 pages are drawn`);
  SEEN.scopes++;
  const pages: Array<[string, string[]]> = [['page 1', textsOf(cioPage1VM(run, st))], ['page 2', textsOf(cioPage2VM(run))]];
  for (const p of STAGE2_IDS) pages.push([p, textsOf(cioStage2PageVM(b2, p, st))]);
  for (const p of ['lookthrough', 'liquidity', 'points', 'methodology'] as const) pages.push([p, textsOf(cioStage3PageVM(b3, p, st))]);
  const cov = coverageOf(b3.facts, null);
  const rowOf = (re: RegExp) => cov.find((c) => re.test(c.analysis))!;
  const costRow = rowOf(/^cost /);
  const eqRow = rowOf(/^equity look-through/);
  const all = [...run.run.selection.ranked, ...run.run.selection.supporting, ...run.run.selection.toConfirm].flatMap((f: Finding) => [f, ...(f.children ?? [])]);
  const h2c = all.find((f: Finding) => f.testId === 'CIO-H2C');
  const ips = h2c ? (h2c.figures as H2C).ips : null;

  // ---- cost: the methodology row reads the IPS cost row's disclosed and nil-counted funds
  if (ips) {
    saw('cost: methodology row = the cost row (disclosed read, nil-counted not read)');
    assert.ok(Math.abs(costRow.coveredCr! - ips.disclosed.cr) < 1e-6, `${where}: cost read ${costRow.coveredCr} = disclosed ${ips.disclosed.cr}`);
    assert.ok(Math.abs(costRow.notCoveredCr! - (ips.nilFundCr ?? 0)) < 1e-6, `${where}: cost not read ${costRow.notCoveredCr} = counted at nil ${ips.nilFundCr}`);
  }
  for (const [page, texts] of pages) for (const t of texts) {
    for (const m of t.matchAll(new RegExp(String.raw`[Dd]isclosed ratios,? on (${MONEY})`, 'g'))) { saw(`cost: "disclosed ratios on" (${page}) = methodology read`); sameMoney(m[1]!, costRow.coveredCr!, `${where} ${page}`); }
    const fig = new RegExp(String.raw`^Amount priced at disclosed ratios: (${MONEY})$`).exec(t);
    if (fig) { saw(`cost: evidence "Amount priced at disclosed ratios" (${page}) = methodology read`); sameMoney(fig[1]!, costRow.coveredCr!, `${where} ${page} evidence`); }
    const nil = new RegExp(String.raw`^Amount in funds with no ratio, counted at nil: (${MONEY})$`).exec(t);
    if (nil) { saw(`cost: evidence "Amount in funds with no ratio, counted at nil" (${page}) = methodology not read`); sameMoney(nil[1]!, costRow.notCoveredCr!, `${where} ${page} evidence`); }
    for (const m of t.matchAll(new RegExp(String.raw`(${MONEY}) in funds with no ratio(?: is)? counted at nil`, 'g'))) { saw(`cost: "in funds with no ratio counted at nil" (${page}) = methodology not read`); sameMoney(m[1]!, costRow.notCoveredCr!, `${where} ${page}`); }
    const r = /cost \([^)]*\) reads least: ([\d.]+%) of (.+?), with (.+?) not read\./.exec(t);
    if (r) {
      saw(`cost: methodology sentence = its row (${page})`);
      assert.equal(r[1], share(costRow.share!), `${where}: ${t}`);
      assert.equal(r[2], costRow.base, `${where}: the sentence names the row's base`);
      sameMoney(r[3]!, costRow.notCoveredCr!, `${where} ${page}`);
    }
    const c = /The cost above the ceiling covers ([\d.]+%) of the value concerned/.exec(t);
    if (c) {
      // another base, named: the whole portfolio (CIO-H2C's coverage), never the methodology's funds priced by a ratio
      saw('cost: "covers P of the value concerned" (points) = CIO-H2C coverage of the portfolio, its own base');
      assert.ok(h2c, `${where}: the cost point has its finding`);
      assert.equal(c[1], share(h2c!.coverage), `${where}: ${t}`);
    }
    // ---- equity look-through: one figure everywhere
    const l = new RegExp(String.raw`Of the (${MONEY}) in lines that hold equity, ([\d.]+%) is looked through to its companies, and (${MONEY}) is not`).exec(t);
    if (l) {
      saw(`equity look-through: look-through page sentence = methodology row`);
      sameMoney(l[1]!, eqRow.baseCr!, `${where} ${page} base`);
      assert.equal(l[2], share(eqRow.share!), `${where} ${page}: ${t}`);
      sameMoney(l[3]!, eqRow.notCoveredCr!, `${where} ${page} not looked through`);
    }
    for (const m of t.matchAll(/on the ([\d.]+%) of equity looked through/g)) { saw(`equity look-through: "on the P of equity looked through" (${page}) = methodology row`); assert.equal(m[1], share(eqRow.share!), `${where} ${page}: ${t}`); }
    for (const m of t.matchAll(/with ([\d.]+%) of equity(?: and ([\d.]+%) of debt)? looked through/g)) {
      saw(`look-through: "with P of equity looked through" (${page}) = methodology rows`);
      assert.equal(m[1], share(eqRow.share!), `${where} ${page}: ${t}`);
      if (m[2]) assert.equal(m[2], share(rowOf(/^debt look-through/).share!), `${where} ${page}: ${t}`);
    }
    // ---- the other readings: a coverage of the methodology's base stated elsewhere would need a pair here
    if (page !== 'methodology') {
      assert.doesNotMatch(t, /of the debt (?:looked through|held through funds and directly) (?:is|are) (?:read|rated|looked through)/, `${where} ${page}: a debt coverage with no pair: ${t}`);
      assert.doesNotMatch(t, /of the mutual funds, ETFs and SIFs (?:has|have|carry|carries) (?:returns|a benchmark)/, `${where} ${page}: a returns coverage with no pair: ${t}`);
    }
  }
}

const scopesOf = (store: Store): string[] => ['family', ...(store.get().lookthrough.result?.scopes ?? []).map((x) => x.basis.key).filter((k) => k !== 'family')];

describe('W-244: two CIO pages never state two coverages of one reading', () => {
  test('known answer, sweep-1 family: the methodology page reads the cost on the Rs 29.83 Cr the cost pages price at disclosed ratios, of Rs 30.92 Cr, Rs 1.09 Cr not read', () => {
    const store = parityStore('sweep-1');
    const b3 = cioStage3OfState(store.get(), REFS);
    assert.ok(b3 && !('why' in b3));
    const row = coverageOf(b3.facts, null).find((c) => c.analysis.startsWith('cost '))!;
    assert.equal(row.analysis, 'cost (the disclosed expense ratios the cost section reads)');
    assert.equal(row.base, 'the funds the cost section prices by an expense ratio');
    assert.deepEqual([row.coveredCr!.toFixed(2), row.baseCr!.toFixed(2), row.notCoveredCr!.toFixed(2), share(row.share!)], ['29.83', '30.92', '1.09', '96.5%']);
    // the cost page (C-47): its evidence panel; page 1: its sentence
    const cost = textsOf(cioStage2PageVM(cioStage2OfState(store.get(), REFS) as never, 'cost', cioStateOf(store.get())));
    assert.ok(cost.includes('Amount priced at disclosed ratios: Rs 29.83 Cr'), cost.filter((x) => /^Amount/.test(x)).join(' | '));
    assert.ok(cost.includes('Amount in funds with no ratio, counted at nil: Rs 1.09 Cr'), cost.filter((x) => /^Amount/.test(x)).join(' | '));
    const run = cioRunOfState(store.get(), REFS);
    const p1 = textsOf(cioPage1VM(run as never, cioStateOf(store.get()))).join('\n');
    assert.match(p1, /Disclosed ratios on Rs 29\.83 Cr of mutual funds and SIFs/);
    assert.match(p1, /Rs 1\.09 Cr in funds with no ratio is counted at nil/);
  });

  test('both parity books and the eight representative books, every scope, the ten pages: every pair agrees or names its base', () => {
    for (const id of ['sweep-1', 'family-a']) {
      const store = parityStore(id);
      SEEN.cases++;
      for (const sc of scopesOf(store)) { store.dispatch({ type: 'scope-picked', key: sc }); checkScope(store, `${id} ${sc}`); }
    }
    withPageBlocks(() => {
      for (const mk of REP_CASES) {
        const c = mk();
        const store = repStoreOf(c, bookBytes(loadSheetJS(), c.book));
        SEEN.cases++;
        for (const sc of scopesOf(store)) { store.dispatch({ type: 'scope-picked', key: sc }); checkScope(store, `${c.id} ${sc}`); }
      }
    });
    assert.equal(SEEN.cases, 10);
    // every pair was met at least once (the test reads what it claims to read)
    const met = [...SEEN.pairs.keys()].join('\n');
    for (const k of ['cost: methodology row', '"Amount priced at disclosed ratios" (cost)', '"Amount in funds with no ratio, counted at nil" (cost)', '"disclosed ratios on" (page 1)', 'in funds with no ratio counted at nil', 'value concerned', 'look-through page sentence', '"on the P of equity looked through" (page 1)']) assert.ok(met.includes(k), `pair not met: ${k}\n${met}`);
    console.log(`W-244 pairs over ${SEEN.cases} books, ${SEEN.scopes} scopes:\n${[...SEEN.pairs].map(([k, n]) => `  ${n} x ${k}`).join('\n')}`);
  });
});
