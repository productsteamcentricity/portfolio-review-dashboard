// covers: E-18 E-34 E-35 E-39 CIO-B7 CIO-E3 insights stage 3 page texts on the parity books
// W-227: the four stage-3 page texts on the two parity books (family-a, sweep-1; synthetic), family and client scope:
// every sentence, point and table passes the stage-3 lints; the tables reconcile with the dashboard's own sections (the
// look-through section's companies and equity exposure, the holdings' values, the liquidity section's lines, the stage-3
// record's coverage, gaps and points); the text is deterministic; and the stage-1 and stage-2 texts are byte for byte those
// of a process that never loads the stage-3 pages (tests/helpers/stage12-texts.ts). With STAGE3_PAGES set to a file path,
// the pages at family scope are printed there as the code prints them (the owner's draft is made from it).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights, type Stage3Input } from '../../../app/src/insights/stage3/run.ts';
import { printStage3Page, stage3Pages, type Stage3Page } from '../../../app/src/insights/pages-stage3.ts';
import type { Cell, EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { printedGaps } from '../../../app/src/insights/pages-stage3-tables.ts';
import { cellTexts, lintMessages, lintStage3Pages } from '../../helpers/stage3-pages-lint.ts';
import { stage12Texts } from '../../helpers/stage12-texts.ts';

const n = (c: Cell | undefined): number => { assert.ok(c && 'n' in c, 'a number'); return (c as { n: number }).n; };
const table = (p: Stage3Page, id: string): EvidenceTable | undefined => p.evidence.tables.find((t) => t.id === id);
const total = (t: EvidenceTable, k: string): number => n(t.rows.find((r) => r.kind === 'total')!.cells[k]);

const printed: string[] = [];
for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`stage 3 pages on ${id}`, () => {
    const store = storeOf(id);
    const rv = store.get().review!;
    const fam = stage2FactsOf(store);
    const section: Stage3Input = { liquiditySection: rv.liquidity.lines.map((l) => ({ label: l.label, holdingIds: l.holdingIds as string[], cr: l.cmv.kind === 'value' ? l.cmv.v : 0 })) };
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const cl = stage2FactsOf(store);
    for (const [scope, x, input] of [['family', fam, section], ['client', cl, {}]] as const) {
      test(`${scope} scope: four pages, lint clean, deterministic; the tables reconcile with the sections`, () => {
        const f = x.withS2;
        const run = runStage3Insights(f, input);
        const results = [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results];
        const pages = stage3Pages({ facts: f, stage3: run, results });
        assert.deepEqual(pages.map((p) => p.text.title), ['Economic look-through', 'Liquidity and cash flow', 'Discussion points', 'Data and methodology']);
        assert.deepEqual(lintMessages(lintStage3Pages(pages)), []);
        for (const c of cellTexts(pages)) assert.doesNotMatch(c, /\brank|\bscreener|\bscore|[\u2013\u2014]/i, `a cell prints "${c}"`);
        assert.equal(JSON.stringify(stage3Pages({ facts: f, stage3: runStage3Insights(f, input), results })), JSON.stringify(pages), 'deterministic');
        const [lt, lq, pts, me] = pages as [Stage3Page, Stage3Page, Stage3Page, Stage3Page];
        const book = f.totalValueCr.kind === 'value' ? f.totalValueCr.v : NaN;
        // page 3: the company total is the section's companies, the sector total its equity exposure
        const eq = f.detail!.equity;
        assert.equal(eq.kind, 'value');
        if (eq.kind === 'value') {
          const secCompanies = (eq.v.companies ?? []).filter((c) => !c.key.startsWith('rest:')).reduce((t, c) => t + c.cr, 0);
          assert.ok(Math.abs(total(table(lt, 'lookthrough.companies')!, 'gross') - secCompanies) < 1e-6, 'companies against the section');
          assert.ok(Math.abs(total(table(lt, 'lookthrough.sectors')!, 'gross') - eq.v.sectors.filter((s) => !s.key.startsWith('rest:')).reduce((t, s) => t + s.cr, 0)) < 1e-6, 'sectors against the section\'s sectors');
        }
        const data = run.lookThrough;
        assert.ok(!('missing' in data));
        if (!('missing' in data)) assert.ok(Math.abs(total(table(lt, 'lookthrough.notLooked')!, 'value') - data.equity.notLookedCr) < 1e-9);
        // page 12: the buckets add to the portfolio; each section line's value is the section's
        assert.ok(Math.abs(total(table(lq, 'liquidity.buckets')!, 'value') - book) < 1e-6, 'buckets against the portfolio');
        // W-229 (W7): the holdings table lists only the holdings outside the two week buckets
        const ht = table(lq, 'liquidity.holdings');
        const weekCr = run.liquidity && !('missing' in run.liquidity) ? run.liquidity.placements.filter((p) => p.bucket === 'week' || p.bucket === 'market').reduce((t, p) => t + p.cr, 0) : NaN;
        assert.ok(Math.abs((ht ? total(ht, 'value') : 0) + weekCr - book) < 1e-6, 'holdings outside the week buckets and the week buckets against the portfolio');
        if (ht) for (const r of ht.rows) assert.doesNotMatch((r.cells.bucket as { t?: string } | undefined)?.t ?? '', /^Within a week/, 'no week row in the holdings table');
        if (scope === 'family') {
          const st = table(lq, 'liquidity.section')!;
          for (const l of section.liquiditySection!) {
            const r = st.rows.find((x) => (x.cells.line as { t: string }).t === l.label)!;
            assert.ok(Math.abs(n(r.cells.section) - l.cr) < 1e-9 && Math.abs(n(r.cells.mine) - l.cr) < 1e-6, l.label);
          }
        }
        // page 14: one row a point; every worded point is printed, the rest counted
        // W-236: one row a point; a point on several fund houses has one line a house under it, adding to its row
        assert.equal(table(pts, 'points.list')?.rows.filter((r) => r.kind !== 'line').length ?? 0, run.priorities.points.length);
        for (const r of table(pts, 'points.list')?.rows ?? []) if (r.kind !== 'line') {
          const ls = table(pts, 'points.list')!.rows.filter((q) => q.kind === 'line' && n(q.cells.n) === n(r.cells.n));
          if (ls.length > 0) for (const k of ['size', 'beyond']) assert.ok(Math.abs(ls.reduce((t, q) => t + n(q.cells[k]), 0) - n(r.cells[k])) < 1e-6, `point ${n(r.cells.n)}: the lines add to its ${k}`);
        }
        assert.equal((pts.points ?? []).length + (pts.unworded ?? 0), run.priorities.points.length);
        // page 15: one row an analysis and a gap, as the record has them
        assert.equal(table(me, 'methodology.coverage')!.rows.length, run.methodology.coverage.length);
        // W-229 (W6): one row an input; every gap of the record is in exactly one row
        const pg = printedGaps(run.methodology);
        assert.equal(table(me, 'methodology.gaps')!.rows.length, pg.length);
        for (const g of run.methodology.gaps) assert.equal(pg.filter((r) => r.from.includes(g)).length, 1, `${g.code} ${g.input}`);
        if (scope === 'family') printed.push(`# ${id} (family scope)\n\n${pages.map(printStage3Page).join('\n\n')}`);
      });
    }
  });
}

test('stage 1 and stage 2 texts byte for byte those of a process without the stage-3 pages', () => {
  const helper = fileURLToPath(new URL('../../helpers/stage12-texts.ts', import.meta.url));
  const r = spawnSync(process.execPath, [helper], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const m = /<<<STAGE12>>>([\s\S]*)<<<END>>>/.exec(r.stdout);
  assert.ok(m, 'the helper printed its texts');
  assert.equal(stage12Texts(), m![1]);
});

test('the printed pages (STAGE3_PAGES)', () => {
  const path = process.env.STAGE3_PAGES;
  if (path) writeFileSync(path, `${printed.join('\n\n')}\n`, 'utf8');
  assert.equal(printed.length, 2);
});
