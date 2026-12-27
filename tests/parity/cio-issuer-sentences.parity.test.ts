// covers: KI-577 CIO-F1 A-21
// CR-0040 (V-234 D3): what the CIO pages say of the issuers of the debt agrees with the issuer table and the IPS single-issuer row of
// the same scope, on both dashboards, over generated debt books: government paper from 0 to 30% of the debt, one to five companies around
// the 15% limit, with and without Treasury Bills, repo and gold. Read: the pages as printed, and every wording the bank could have
// chosen for the same finding, since a page prints one of them by an order that the 13 books do not walk through.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bothSides, debtBooks, twoIrrWithLineAt, type Side } from '../helpers/generated-debt-books.ts';
import { saysWithin } from '../helpers/cio-issuer-limit.ts';
import { debtEvidence } from '../../app/src/insights/pages-stage2-tables.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { allFitting, clausesOf } from '../../app/src/insights/language/clauses.ts';
import { composeObservation, newPage } from '../../app/src/insights/language/compose.ts';
import { firstWord } from '../../app/src/insights/language/lint.ts';
import '../../app/src/insights/language/bank/index.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const f1Of = (s: Side): InsightFinding[] => s.run.results.flatMap((r) => (r.kind === 'fired' ? r.findings : [])).flatMap((f) => [f, ...(f.children ?? [])]).filter((f) => f.testId === 'CIO-F1');
/** Every wording of every role that fits the finding, rendered. */
function wordings(f: InsightFinding): string[] {
  const set = clausesOf('CIO-F1')! as Any, view = { ...set.view(f), coverage: f.coverage };
  const ctx = { items: set.items ?? {}, names: set.names(view) };
  return ['claim', 'evidence', 'notes', 'implication'].flatMap((role) => allFitting(set[role], view, ctx)).flatMap((c) => c.sentences.map((r) => r.text));
}
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
type Read = { rows: Array<{ name: string; share: string }>; actual: number; within: boolean; sovereignCr: number };
function tableOf(s: Side): Read {
  const t = debtEvidence(s.facts).tables.find((x) => x.id === 'debt.issuers')!;
  const rows = t.rows.filter((r) => !r.kind).map((r) => ({ name: (r.cells.issuer as { t: string }).t, share: (r.cells.share as { text: string }).text }));
  const ips = s.facts.detail!.ips as Any, row = ips.v.rows.find((r: Any) => r.key === 'snIssuer');
  return { rows, actual: row.actual, within: row.actual !== null && !row.breach, sovereignCr: t.rows.filter((r) => !r.kind && /Government|Treasury/.test((r.cells.issuer as { t: string }).t)).reduce((x, r) => x + (r.cells.value as { n: number }).n, 0) };
}
/** What a text says against the table or the row; empty when it agrees. */
function against(text: string, t: Read): string[] {
  const out: string[] = [];
  for (const s of text.replace(/^(- |\d+\. )/, '').split(/(?<=\.)\s+(?=[A-Z0-9])/)) {
    const big = /(?:the largest issuer, |On the largest issuer, |rests on one borrower, |^One issuer, )/i.exec(s);
    if (big && !s.slice(big.index + big[0].length).startsWith(t.rows[0]!.name)) out.push(`names another than ${t.rows[0]!.name} as the largest: ${s}`);
    if (saysWithin(s) && !t.within) out.push(`says within, the row is ${t.actual}%: ${s}`);
    if (!/portfolio/.test(s)) for (const r of t.rows) {
      if (!new RegExp(`(?:^|[^\\w])${esc(r.name)}`).test(s)) continue;
      const own = s.replace(/(?:above|against)(?: the| a)?(?: profile's)? [\d.]+%(?: the IPS table allows one issuer| single-issuer limit| limit(?: for one issuer)?)?|against the profile's [\d.]+% limit for one issuer|Past the [\d.]+% single-issuer limit|[\d.]+% of the credit|limit of [\d.]+% of the debt for one issuer/gi, '');
      for (const [p] of own.matchAll(/\d+(?:\.\d+)?%/g)) if (p !== r.share && Number.parseFloat(p) !== Number.parseFloat(r.share)) out.push(`states ${p} for ${r.name}, the table ${r.share}: ${s}`);
      if (/above the [\d.]+%|Past the/.test(s) && Number.parseFloat(r.share) <= 15) out.push(`calls ${r.name} at ${r.share} above the limit: ${s}`);
    }
  }
  return out;
}

describe('V-234 D3: every sentence on the issuers of the debt agrees with the issuer table, on generated books', () => {
  const count = { books: 0, positive: 0, governmentLeads: 0, above: 0, several: 0, spread: 0 };
  const faults: string[] = [];
  test('the pages as printed, and every wording that fits, over 165 books on both dashboards', async () => {
    for (const b of debtBooks()) {
      const sides = await bothSides(b);
      const [p, n] = sides.map(tableOf) as [Read, Read];
      assert.deepEqual(p.rows, n.rows, `${b.id}: the same issuer table on both`);
      assert.ok(Math.abs(p.actual - n.actual) < 1e-9 && p.within === n.within, `${b.id}: the same IPS row on both`);
      count.books++;
      for (const s of sides) {
        const t = tableOf(s), fs = f1Of(s);
        const words = [...s.texts, ...fs.flatMap(wordings)];
        // with the "high grade" opener used by another item, the positive takes the next wording that fits
        for (const f of fs.filter((x) => x.severity === 'positive')) for (const w of wordings(f)) { const page = newPage(); page.openers.add(firstWord(w)); words.push(composeObservation(f, page)!.paragraphs[0]!); }
        for (const w of words) for (const x of against(w, t)) faults.push(`${s.side}, ${b.id}: ${x}`);
        for (const w of words) for (const m of w.matchAll(/Rs ([\d.]+) (Cr|lakh) (?:is )?in government paper/g)) if (Math.abs(Number(m[1]) / (m[2] === 'lakh' ? 100 : 1) - t.sovereignCr) > 0.006) faults.push(`${s.side}, ${b.id}: government paper ${t.sovereignCr}: ${w}`);
        if (fs.some((f) => f.severity === 'positive')) { count.positive++; if (/Government|Treasury/.test(t.rows[0]!.name)) count.governmentLeads++; if (words.some((w) => /the largest issuer, /.test(w))) count.spread++; }
        const over = fs.filter((f) => f.severity !== 'positive').length; if (over > 0) count.above++; if (over > 1) count.several++;
      }
    }
    assert.deepEqual([faults.length, ...new Set(faults)].slice(0, 12), [0]);
  });
  test('the books reach every case: a positive line, government paper as the largest row inside the limit, a company above it, two above it, the "spread" wording', () => {
    assert.equal(count.books, 165);
    for (const [k, v] of Object.entries(count)) assert.ok(v >= 5, `${k}: ${v}`);
  });
  test('the reviewer\'s case, the current page with the committed records: two-irr, Client A, one hybrid fund at 0.9 of its value', async () => {
    const s = await twoIrrWithLineAt('ICICI Pru Balanced Advantage Fund(G)', 0.9), t = tableOf(s);
    assert.deepEqual(t.rows.slice(0, 2).map((r) => [r.name, Number.parseFloat(r.share).toFixed(1)]), [['Government of India', '14.9'], ['Small Industries Development Bank of India', '8.1']]);
    assert.equal(t.within, true);
    const said = s.texts.filter((x) => /high grade/.test(x));
    assert.equal(said.length, 1);
    assert.match(said[0]!, /of the credit in the Rs [\d.]+ lakh of debt is high grade, and no issuer passes the 15\.0% limit\.$/);
    assert.deepEqual(s.texts.flatMap((x) => against(x, t)), []);
  });
});
