// covers: AC-20 U-07
// CR-0055: Cost Efficiency (C-47) in the exported decks of the synthetic books: one page in each, its figures alike on the tile, the bars,
// the table and the first line and as the workbook's Cost Efficiency sheet writes them, holding by holding; no sentence against the plan
// or the ceiling of the same deck. A book with no fee has no slide, with its reason in the picker.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS, smallBook, type DeckBook } from '../fixtures/deck-books.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { variedBook } from '../helpers/varied-books.ts';
import { costSlideFaults, linesOf, textNamed, tilesOf, type CostSheet } from '../helpers/cost-slide-checks.ts';
import { layoutFindings } from '../acceptance/deck-acceptance-checks.ts';
import { cioStage2OfState, cioStateOf } from '../../app/src/ui/store.ts';
import { cioStage2PageVM } from '../../app/src/views/cio-stage2-vm.ts';
import { cioEditOf } from '../../app/src/views/cio-pages-vm.ts';
import { OWN_WORDS_IN_NOTES } from '../../app/src/exports/pptx/components/C-47-cost-efficiency.ts';
import { cioStage2Sheet } from '../../app/src/exports/xlsx/sheets/cio-stage2.ts';
import { NOT_FOR_A_CLIENT } from '../../app/src/commentary/say.ts';
import { R_NO_FEE, R_S2_NOTHING } from '../../app/src/views/deck-picker-vm.ts';
import type { CellSpec } from '../../app/src/exports/xlsx/spec.ts';

/** The rows of the cost table as the workbook's sheet writes them. */
function sheetOf(d: BookDeck): CostSheet {
  const s = d.store.get(), rows = cioStage2Sheet(cioStage2OfState(s) ?? null, cioStateOf(s), 'cost', 'Family').rows as CellSpec[][];
  const v = (c: CellSpec | undefined): string | number | null => (c && 'v' in c ? c.v : null);
  const start = rows.findIndex((r) => v(r[0]) === 'Header'), head = rows[start]!.map(v);
  const col = (re: RegExp): number => head.findIndex((h) => typeof h === 'string' && re.test(h));
  const [name, value, fee] = [col(/^Holding/), col(/^Value/), col(/^Fee a year/)];
  const end = rows.findIndex((r, i) => i > start && v(r[0]) === 'Total');
  const num = (c: CellSpec | undefined): number | null => { const x = v(c); return typeof x === 'number' ? x : null; };
  return {
    fees: rows.slice(start + 1, end).filter((r) => v(r[0]) === 'Row').map((r) => ({ name: String(v(r[name])), valueCr: num(r[value])!, rupees: num(r[fee]) })),
    total: { valueCr: num(rows[end]![value])!, rupees: num(rows[end]![fee])! },
  };
}
const pageOf = (d: BookDeck) => { const s = d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-47'); assert.equal(s.length, 1, `${d.book.id}: one page`); return s[0]!; };

describe('one slide in every deck', () => {
  test('the three books, with a profile and without, and the deck with a plan; a spread of others', async () => {
    const decks: Array<[string, BookDeck]> = [];
    for (const book of DECK_BOOKS) for (const profile of [undefined, 1]) decks.push([`${book().id}, profile ${profile ?? 'none'}`, await deckOfBook(book(), { channel: 'release', toggles: true, ...(profile === undefined ? { after: (s: BookDeck['store']) => s.dispatch({ type: 'ips-profile', profile: null }) } : { profile }) })]); // the ticks choose a profile: taken back
    decks.push(['with a plan', await rebalancingDeck({ channel: 'release', toggles: true })]);
    const found: string[] = [];
    for (const [name, d] of decks) {
      // the small book with no profile: the cost page has nothing to report, so it has no slide, as before CR-0055
      if (name === 'small, profile none') { assert.ok(!d.ofSlide.includes('C-47') && JSON.stringify(d.plan).includes(R_S2_NOTHING), name); continue; }
      const s = pageOf(d);
      found.push(...costSlideFaults(s, sheetOf(d)).map((f) => `${name}: ${f}`), ...layoutFindings(s, 'C-47').map((f) => `${name}: ${f.check} ${f.detail}`));
      // the ceiling: the one the cost finding reads, on every slide that speaks of one; without a profile no slide does
      const ceilings = (t: string): string[] => [...t.matchAll(/ceiling (?:used )?(?:of )?(\d+(?:\.\d+)?%)/g)].map((m) => Number(m[1]!.slice(0, -1)).toFixed(2));
      const observed = ceilings(d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-44').map((x) => textNamed(x, 'C-44 text')).join('\n'));
      const own = ceilings([textNamed(s, 'C-47 lead'), ...tilesOf(s)].join('\n'));
      if (/none$/.test(name)) { if (observed.length + own.length > 0) found.push(`${name}: a ceiling with no profile chosen: ${[...observed, ...own].join()}`); }
      else if (own.length !== 2 || new Set([...observed, ...own]).size !== 1) found.push(`${name}: ceilings ${observed.join()} on the observations, ${own.join()} here`);
      const words = [textNamed(s, 'C-47 lead'), ...textNamed(s, 'C-47 text').split('\n')];
      for (const w of words) for (const [what, re] of NOT_FOR_A_CLIENT) if (re.test(w)) found.push(`${name}: ${what}: ${w}`);
      if (process.env.C47_PRINT) console.log(`== ${name}\n${words.join('\n')}\n${tilesOf(s).join(' | ')}\n${linesOf(s).map((r) => r.join(' | ')).join('\n')}\n${textNamed(s, 'chrome footnote')}`);
      if (process.env.C47_OUT) (await import('node:fs')).writeFileSync(`${process.env.C47_OUT}/${name.replace(/\W+/g, '-')}.pptx`, d.bytes);
    }
    assert.deepEqual(found, []);
  });

  test('an analyst\'s text too long for the slide: whole in the notes, told in the audit entry, nothing of it on the slide; no other deck is told', async () => {
    const words = `My own words. ${'Some invented words that take room on the page. '.repeat(120).trim()}`;
    const edit = (store: BookDeck['store']): void => {
      const s = store.get(), vm = cioStage2PageVM(cioStage2OfState(s) as never, 'cost', cioStateOf(s)), it = vm.sections.flatMap((x) => x.items)[0]!;
      store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm.scopeKey, words) });
    };
    const d = await deckOfBook(DECK_BOOKS[1]!(), { channel: 'release', toggles: true, profile: 1, after: edit });
    const s = pageOf(d);
    assert.ok(s.notes.includes(words));
    assert.doesNotMatch(s.shapes.map((x) => x.text).join('\n'), /My own words|speaker notes/);
    assert.deepEqual([...costSlideFaults(s, sheetOf(d)), ...layoutFindings(s, 'C-47')], []);
    assert.equal(d.store.get().exportLog.at(-1)!.detail.notices, OWN_WORDS_IN_NOTES(1));
    const plain = await deckOfBook(DECK_BOOKS[1]!(), { channel: 'release', toggles: true, profile: 1 });
    assert.ok(!('notices' in plain.store.get().exportLog.at(-1)!.detail));
  });

  test('a book of shares and bonds only has no fee: no slide, and the picker says why', async () => {
    const small = smallBook();
    const book: DeckBook = { ...small, book: small.book.slice(0, 2).map((r, i) => ({ ...r, name: i === 0 ? 'HDFC Bank Ltd' : 'Infosys Ltd', product: 'Direct Equity', cat: 'Large Cap', amc: '' })), holdings: 2 };
    const d = await deckOfBook(book, { channel: 'release', toggles: true });
    assert.ok(!d.ofSlide.includes('C-47'));
    const why = JSON.stringify(d.plan);
    assert.ok(why.includes(R_NO_FEE) || /Nothing to report on this page/.test(why), 'a reason is given');
  });
});

test('twelve books of the spread, the slide ticked: one page, every figure alike', async () => {
  const found: string[] = [];
  let slides = 0;
  for (let n = 1; n <= 12; n++) {
    const v = variedBook(n);
    const d = await deckOfBook(v.book, { channel: 'release', toggles: true, ...(v.profile === undefined ? {} : { profile: v.profile }) });
    if (!d.ofSlide.includes('C-47')) continue;
    slides++;
    const s = pageOf(d);
    found.push(...costSlideFaults(s, sheetOf(d)).map((f) => `book ${n}: ${f}`), ...layoutFindings(s, 'C-47').map((f) => `book ${n}: ${f.check} ${f.detail}`));
  }
  assert.deepEqual(found, []);
  assert.ok(slides >= 10, String(slides));
});
