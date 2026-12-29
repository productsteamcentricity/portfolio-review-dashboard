// The live page and the new dashboard on the same books, figure by figure (W-184). Each book goes through both pages whole
// (both-live.ts, both-new.ts), both decks and both workbooks are read into facts (both-facts.ts), and every fact the live
// page prints is compared with the new one at the precision printed. Each difference is matched to an entry of
// both-dashboards-ledger.json, which names the decision or ruling it comes from; one without an entry is new.
//
//   node tests/parity/both-dashboards.ts [--books family-a,lakh] [--sample <folder>] --out <folder>
//
// --out gets differences.csv, only-live.csv and summary.json (keep it outside the repository).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLive } from './both-live.ts';
import { runNew } from './both-new.ts';
import { BOOKS, bookById } from './both-books.ts';
import { canon, dateOf, newSide, readBook, readDeck, type Fact, type Side } from './both-facts.ts';

export type Kind = 'differs' | 'only-live';
export type Entry = { id: string; status: 'decided' | 'open'; kind?: Kind; file?: 'deck' | 'workbook'; subject: string; key?: string; field?: string; live?: string; new?: string; books?: string[]; within?: number; mode?: 'RO' | 'RB'; reference: string; note: string };
export type Difference = { book: string; mode: 'RO' | 'RB'; kind: Kind; file: string; subject: string; key: string; field: string; live: string; new: string; ledger: string | null };
export type SentenceGap = { book: string; mode: 'RO' | 'RB'; file: string; subject: string; missing: string[]; text: string };
export type Result = { book: string; mode: 'RO' | 'RB'; compared: number; equal: number; differences: Difference[]; onlyNew: Record<string, number>; sentences: { figures: number; found: number; gaps: SentenceGap[] }; clashes: { live: string[]; new: string[] } };

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ledger = (): Entry[] => (JSON.parse(fs.readFileSync(path.join(HERE, 'both-dashboards-ledger.json'), 'utf8')) as { entries: Entry[] }).entries;

const NUM = /[-−+]?\d[\d,]*(?:\.\d+)?(?:e[-+]?\d+)?/gi;
type N = { v: number; dp: number };
function numbers(s: string): N[] {
  return (s.replace(/(₹|Rs) ?/g, '').match(NUM) ?? []).map((t) => { const c = t.replace(/[,+]/g, '').replace('−', '-'); return { v: Number(c), dp: Math.min(2, /\.(\d+)/.exec(c)?.[1]!.length ?? 0) }; });
}
/** A cell with nothing in it, or a zero: a matrix prints a blank where the other prints 0.00. */
const nothing = (s: string): boolean => /^(|0|0\.0+|0\.00%)$/.test(s.trim());

/** The words of a printed text beside its numbers ("360 ONE Liquid": "oneliquid"), without what only writes a figure: its unit, the mark of
 * a partial figure, and "to" or "of" between two figures. Spaces do not count, as for a text without a number. */
export const wordsOf = (s: string): string => canon(s.replace(/\bRs(?=[ .\d])/g, ' ')).replace(/(\d%?) ?(?:crore|cr|lakhs?|l|pp|bps|yrs|p|s|e)(?![a-z])/g, '$1').replace(/(\d%?)\.? (?:to|of) (?=\d)/g, '$1 ').replace(/[^a-z]+/g, '');
/** A line of more than twelve words that ends in a full stop: its figures are compared, its wording is each page's own. */
const sentence = (s: string): boolean => s.split('\n').some((l) => /\.$/.test(l.trim()) && l.trim().split(/\s+/).length > 12);

/** Two printed texts give the same figure or the same name: the same date, the same numbers at the coarser of the two precisions and, in a
 * name with a number in it ("360 ONE Liquid"), the same words, or without a number the same words. */
export function same(a: string, b: string, raw = false): boolean {
  if (a === b || (nothing(a) && nothing(b))) return true;
  const da = dateOf(a); const db = dateOf(b);
  if (da !== null || db !== null) return da === db;
  const [x, y] = [numbers(a), numbers(b)];
  if (!x.length && !y.length) return canon(a).replace(/ /g, '') === canon(b).replace(/ /g, '');
  if (x.length !== y.length) return canon(a).replace(/ /g, '') === canon(b).replace(/ /g, '');
  if (!sentence(a) && !sentence(b) && wordsOf(a) !== wordsOf(b)) return false;
  return x.every((n, i) => { const m = y[i]!; const dp = raw ? Math.max(n.dp, m.dp) : Math.min(n.dp, m.dp); return Math.abs(n.v - m.v) <= 0.5 * 10 ** -dp + 1e-9; });
}

const near = (a: string, b: string, by: number): boolean => { const [x, y] = [numbers(a), numbers(b)]; return x.length === 1 && y.length === 1 && Math.abs(x[0]!.v - y[0]!.v) <= by; };
const rx = (p: string | undefined, v: string): boolean => p === undefined || new RegExp(p, 'i').test(v);
export function classify(d: Omit<Difference, 'ledger'>, entries: readonly Entry[]): string | null {
  return entries.find((e) => (e.kind === undefined || e.kind === d.kind) && (e.file === undefined || e.file === d.file) && rx(`^(${e.subject})$`, d.subject) && rx(e.key, d.key) && rx(e.field, d.field)
    && rx(e.live, d.live) && rx(e.new, d.new) && (e.books === undefined || e.books.includes(d.book) || (e.books.includes('sweep') && d.book.startsWith('sweep-'))) && (e.mode === undefined || e.mode === d.mode) && (e.within === undefined || near(d.live, d.new, e.within)))?.id ?? null;
}

export function compareSides(book: string, mode: 'RO' | 'RB', live: Side, next: Side, entries: readonly Entry[]): Result {
  const differences: Difference[] = [];
  let compared = 0; let equal = 0;
  for (const [id, f] of live.facts) {
    if (/^(value|% eq|%)$/i.test(f.text)) continue; // a heading of the live analytics sheets
    const g = next.facts.get(id) ?? null;
    if (g === null && (nothing(f.text) || f.text === '—')) continue;
    const d = { book, mode, kind: (g === null ? 'only-live' : 'differs') as Kind, file: f.file, subject: f.subject, key: f.key, field: f.field, live: f.text, new: g?.text ?? '' };
    if (g !== null) { compared++; if (same(f.text, g.text, f.file === 'workbook' && f.field !== 'aum')) { equal++; continue; } }
    differences.push({ ...d, ledger: classify(d, entries) });
  }
  const onlyNew: Record<string, number> = {};
  for (const [id, f] of next.facts) if (!live.facts.has(id) && !nothing(f.text)) { const k = `${f.file} ${f.subject} / ${f.field}`; onlyNew[k] = (onlyNew[k] ?? 0) + 1; }
  // a sentence's figures: each is looked for anywhere in the other page's files
  const have = new Set(numbers(next.text).map((n) => Math.abs(n.v).toFixed(2)));
  const gaps: SentenceGap[] = []; let figures = 0; let found = 0;
  for (const s of live.sentences) {
    const ns = [...new Set(numbers(s.text.replace(/\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g, '')).filter((n) => n.dp > 0).map((n) => Math.abs(n.v).toFixed(2)))];
    const missing = ns.filter((n) => !have.has(n));
    figures += ns.length; found += ns.length - missing.length;
    if (missing.length) gaps.push({ book, mode, file: s.file, subject: s.subject, missing, text: s.text.replace(/\s+/g, ' ') });
  }
  return { book, mode, compared, equal, differences, onlyNew, sentences: { figures, found, gaps }, clashes: { live: live.clashes, new: next.clashes } };
}

/** One book through both pages, Review Only and (with a plan) With Rebalancing. */
export async function compareBook(id: string, o: { sample?: string; modes?: Array<'RO' | 'RB'>; entries?: readonly Entry[] } = {}): Promise<Result[]> {
  const book = bookById(id, o.sample);
  const entries = o.entries ?? ledger();
  const out: Result[] = [];
  for (const mode of o.modes ?? (['RO', 'RB'] as const)) {
    if (mode === 'RB' && !book.plan.length) continue;
    const input = { ...book, plan: mode === 'RB' ? book.plan : [] };
    const l = await runLive(input);
    const n = await runNew(input);
    const of = (k: 'name' | 'client'): string[] => [...new Set((l.model.holdings as Array<Record<string, string>>).map((h) => h[k]!))];
    const read = { names: of('name'), clients: of('client') };
    const live = readBook(l.book, read, await readDeck(l.deck, read));
    const next = await readDeck(n.deck, read, newSide());
    for (const c of n.clientDecks) await readDeck(c.deck, read, next, c.client);
    readBook(n.book, read, next);
    out.push(compareSides(id, mode, live, next, entries));
  }
  return out;
}

const csv = (rows: ReadonlyArray<ReadonlyArray<string>>): string => `\ufeff${rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""').replace(/\s+/g, ' ')}"`).join(',')).join('\n')}\n`;

async function main(argv: readonly string[]): Promise<void> {
  const arg = (n: string): string | undefined => { const i = argv.indexOf(n); return i < 0 ? undefined : argv[i + 1]; };
  const dir = arg('--out');
  if (!dir) throw new Error('give --out <folder>, outside the repository');
  fs.mkdirSync(dir, { recursive: true });
  const sample = arg('--sample');
  const ids = arg('--books')?.split(',') ?? BOOKS.filter((b) => b !== 'sample' || sample !== undefined);
  const results: Result[] = [];
  for (const id of ids) results.push(...await compareBook(id, { ...(sample === undefined ? {} : { sample }) }));
  const ds = results.flatMap((r) => r.differences);
  fs.writeFileSync(path.join(dir, 'differences.csv'), csv([['ledger', 'book', 'mode', 'kind', 'file', 'subject', 'about', 'figure', 'live', 'new'], ...ds.map((d) => [d.ledger ?? 'NEW', d.book, d.mode, d.kind, d.file, d.subject, d.key, d.field, d.live, d.new])]));
  fs.writeFileSync(path.join(dir, 'sentences.csv'), csv([['book', 'mode', 'file', 'subject', 'figures not found', 'live sentence'], ...results.flatMap((r) => r.sentences.gaps.map((g) => [g.book, g.mode, g.file, g.subject, g.missing.join(' '), g.text]))]));
  const summary = results.map((r) => ({ book: r.book, mode: r.mode, compared: r.compared, equal: r.equal, differs: r.differences.filter((d) => d.kind === 'differs').length, onlyLive: r.differences.filter((d) => d.kind === 'only-live').length, unmatched: r.differences.filter((d) => d.ledger === null).length, sentenceFigures: r.sentences.figures, sentenceFound: r.sentences.found, clashes: r.clashes, onlyNew: r.onlyNew }));
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 1));
  for (const s of summary) console.log(`${s.book} ${s.mode}: ${s.compared} compared, ${s.equal} equal, ${s.differs} differ, ${s.onlyLive} only live, ${s.unmatched} without an entry; sentence figures ${s.sentenceFound} of ${s.sentenceFigures}`);
  const by = new Map<string, number>();
  for (const d of ds) by.set(d.ledger ?? 'NEW', (by.get(d.ledger ?? 'NEW') ?? 0) + 1);
  console.log([...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
}

export type { Fact };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
