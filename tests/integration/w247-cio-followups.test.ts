// covers: CR-0020 D257 CIO-H2C CIO-B4 CIO-E2 insights stage 2 and stage 3 page texts, the CR-0020 follow-ups
// W-247: four recorded points of the CIO pages (the shared insight engine; the new dashboard, and the current dashboard's
// bundle). Known answers, each test failing on the code before its own change:
//   (1) KI-539: an amount in basis points or rupees printed beside a limit it has crossed by less than the rounding never
//       reads as on the other side of the limit from the verdict, and a real breach never prints "0 basis points" or
//       "Rs 0.00 Cr" beyond it: a cost of 75.3 judged above a ceiling of 75 prints "75.3 basis points", 0.3 above it; a house
//       Rs 30,000 beyond the cap in a sentence in Crore prints "Rs 30,000"; a line Rs 0.49996 Cr under a Rs 0.50 Cr ticket
//       prints "Rs 0.49996 Cr" beside it; the points table's amount beyond a limit prints "Rs 0.003 Cr".
// The later points of the ticket follow below their own headings.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
await import('../../app/src/insights/language/index.ts');
const F = await import('../../app/src/insights/language/format.ts');
const { registeredTests, clausesOf } = await import('../../app/src/insights/language/clauses.ts');
const { POINT_PHRASINGS } = await import('../../app/src/insights/language/bank/stage3-points.ts');
const { renderSentence } = await import('../../app/src/insights/language/template.ts');
const { lintSentence } = await import('../../app/src/insights/language/lint.ts');

const num = (s: string): number => Number(s.replace(/[^\d.]/g, ''));
const r = (src: string, v: object): string => renderSentence(src, v, { items: {}, names: ['Balanced', 'X House'] })?.text ?? '';
type Ph = { id: string; sentences: string[] };
const phrasings = (t: string): Ph[] => { const s = clausesOf(t)! as unknown as Record<string, Ph[] | undefined>; return ['claim', 'evidence', 'notes', 'implication', 'discussion', 'moderate', 'dataLimited'].flatMap((k) => s[k] ?? []); };

describe('(1) KI-539: an amount beside a limit agrees with the verdict and a breach never prints as nil', () => {
  test('format: basis points beside a ceiling, on the verdict\'s side, a grid around two ceilings', () => {
    for (const limit of [75, 110]) for (const d of [-0.6, -0.5, -0.4, -0.04, 0, 0.004, 0.04, 0.3, 0.49, 0.5, 0.6, 1.4]) {
      const b = limit + d;
      for (const above of d > 0 ? [true, false] : [false]) {
        const t = F.bpsBeside(b, { limit, above });
        assert.match(t, /^[\d,]+(?:\.\d{1,4})? basis points$/, t);
        if (above) assert.ok(num(t) > limit, `${b} judged above ${limit}: ${t}`);
        else assert.ok(num(t) <= limit, `${b} judged inside ${limit}: ${t}`);
      }
    }
    assert.equal(F.bpsBeside(75.3, { limit: 75, above: true }), '75.3 basis points');
    assert.equal(F.bpsBeside(75.04, { limit: 75, above: true }), '75.04 basis points');
    assert.equal(F.bpsBeside(75.3, { limit: 75, above: false }), '75 basis points');
    assert.equal(F.bpsBeside(76.2, { limit: 75, above: true }), '76 basis points');
    assert.equal(F.bpsBeside(80, 75), '80 basis points', 'with no verdict given, as bps()');
    assert.equal(F.bpsAcross(0.3), '0.3 basis points');
    assert.equal(F.bpsAcross(0.04), '0.04 basis points');
    assert.equal(F.bpsAcross(7), '7 basis points');
    assert.equal(F.moneyAcross(0.003, 'Cr'), 'Rs 30,000');
    assert.equal(F.moneyAcross(0.0004, 'lakh'), 'Rs 4,000');
    assert.equal(F.moneyAcross(1.2, 'Cr'), 'Rs 1.20 Cr');
    assert.equal(F.crAcross(0.003), 'Rs 0.003 Cr');
    assert.equal(F.crAcross(0.42), 'Rs 0.42 Cr');
    assert.equal(F.crBeside(0.49996, 0.5), 'Rs 0.49996 Cr');
    assert.equal(F.crBeside(0.4996, 0.5), 'Rs 0.4996 Cr');
    assert.equal(F.crBeside(0.42, 0.5), 'Rs 0.42 Cr');
    assert.equal(F.crBeside(0.6, 0.5), 'Rs 0.60 Cr');
  });

  // the cost of 75.3 judged above a ceiling of 75, Rs 6,000 a year above it on Rs 2.00 Cr, beside Regular plans of Rs 1.5 Cr a year
  const COST = { pos: false, ips: false, bps: 75.3, over: 0.3, ceiling: 75, vs: { limit: 75, above: true }, rupeesOver: 6000, rupees: 1.506e5, base: 2, profile: 'Balanced', noFee: null,
    h1: 1.5e7, h1Bps: 90, covers: true, hasH2C: true, asm: null, discOnly: false, anyNil: false };
  test('every cost sentence beside the ceiling: the cost prints above the ceiling and the distance never as nil', () => {
    const sets = ['CIO-H2C', 'MERGE-cost'].filter((t) => clausesOf(t));
    assert.equal(sets.length, 2);
    let n = 0;
    for (const t of sets) for (const p of phrasings(t)) for (const src of p.sentences) {
      if (!/\{bps:ceiling\}|above the ceiling/.test(src)) continue;
      const text = r(src, COST);
      if (text === '') continue;
      n++;
      assert.doesNotMatch(text, /(?<![\d.])75 basis points a year|(?<![\d.,])0 basis points|Rs 0\.00 Cr|Rs 0\.0 lakh/, `${t} ${p.id}: ${text}`);
      assert.deepEqual(lintSentence(text, { names: ['Balanced'] }).filter((l) => /rupee|mixed/.test(l.rule)), [], `${t} ${p.id}: ${text}`);
    }
    assert.ok(n >= 20, `${n} sentences rendered`);
    const one = r(phrasings('CIO-H2C').find((p) => p.id === 'h2c.c.cost')!.sentences[0]!, COST);
    assert.match(one, /75\.3 basis points a year .*, 0\.3 basis points above the Balanced profile's ceiling of 75 basis points\./, one);
    const inside = r(phrasings('CIO-H2C').find((p) => p.id === 'h2c.p.row.0')!.sentences[0]!, { ...COST, pos: true, ips: true, vs: { limit: 75, above: false } });
    assert.match(inside, /costs 75 basis points a year .* inside the Balanced profile's ceiling of 75 basis points/, inside);
  });
  test('page 1\'s overall view and the headline of the cost item read the cost beside the ceiling', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/language/overall.ts'), 'utf8');
    const costLines = src.split('\n').filter((l) => /\{bps:ceiling\}/.test(l));
    assert.ok(costLines.length >= 5);
    for (const l of costLines) assert.doesNotMatch(l, /\{bps:(?:bps|over)\}/, l.trim());
    for (const t of ['CIO-H2C', 'MERGE-cost']) assert.equal((clausesOf(t)!.headline as { beside?: string }).beside, 'vs', t);
  });
  test('the discussion points: an amount beyond a limit never prints as nil in the sentence\'s unit', () => {
    const P = new Map(POINT_PHRASINGS.map((p) => [p.id, p.sentence]));
    const b4 = r(P.get('p.b4')!, { house: 'X House', cr: 5.2, pct: 20.006, beyond: 0.003, cap: 20 });
    assert.match(b4, /Rs 5\.20 Cr, 20\.01% of the mutual fund money, Rs 30,000 beyond the 20\.0% limit/, b4);
    const b5 = r(P.get('p.b5')!, { top: 'X House', pct: 10.004 + 0.002, beyond: 0.0002, limit: 10, unit: 'scheme' });
    assert.doesNotMatch(b5, /Rs 0\b|Rs 0\.0/, b5);
    const cost = r(P.get('p.cost')!, { over: 4000, h1: 1.2e7, profile: 'Balanced' });
    assert.match(cost, /the Rs 4,000 a year its funds cost above/, cost);
    for (const id of ['p.b4', 'p.b4n', 'p.b4h', 'p.b4hr', 'p.b5', 'p.e2', 'p.cost', 'p.b7s', 'p.limit', 'p.subject']) assert.match(P.get(id)!, /:across\}/, id);
  });
  test('the allocation outside a band: the rupees beyond its edge are an amount across the limit', () => {
    for (const p of phrasings('CIO-E2').filter((x) => x.id.startsWith('e2.c.'))) for (const s of p.sentences) for (const m of s.matchAll(/\{money:(gapCr|gap2Cr)(:\w+)?\}/g)) assert.equal(m[2], ':across', `${p.id}: ${s}`);
    const t = r(phrasings('CIO-E2').find((p) => p.id === 'e2.c.above')!.sentences[0]!, { Row: 'Equity', is: 'is', pct: 60.006, gapCr: 0.0018, band: '40% to 60%', profile: 'Balanced' });
    assert.match(t, /Rs 18,000 above the top/, t);
  });
  test('the tables: the amount beyond a limit and a line beside its minimum ticket', async () => {
    const { beyondCell } = await import('../../app/src/insights/pages-stage3-tables.ts');
    const cell = beyondCell({ size: { perYear: false }, atStake: { beyondLimitCr: 0.003 }, findings: [], subject: { key: 'house:x' } } as never) as { text?: string };
    assert.equal(cell.text, 'Rs 0.003 Cr');
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/pages-stage2-tables.ts'), 'utf8');
    assert.match(src, /value: num\(cr, crBeside\(cr, ticket\)\)/, 'the alternates table prints a line beside its ticket');
    assert.match(fs.readFileSync(path.join(REPO, 'app/src/insights/pages-stage3-tables.ts'), 'utf8'), /beyond: num\(x\.beyondCr, crAcross\(x\.beyondCr\)\)/);
  });
});

// ------------------------------------------------------------------------------------------------- (2) the house cap, no profile
//   (2) review V-212: with no IPS profile chosen, the fund-house check judges the overlap section's 20.0% cap by the one rule
//       of the five limits (the share at four decimals of a point above the cap, KI-550, CR-0033; the owner, 22 Dec 2026: only
//       above is a breach). A house at 20.00004% is inside the cap; at 20.004% it is above and prints "20.0040%", at 20.006%
//       above and prints "20.01%".
const { CIO_B4 } = await import('../../app/src/insights/tests/cio-b4.ts');
const { book } = await import('../helpers/insight-facts.ts');
const { withDetail } = await import('../helpers/insight-detail.ts');
describe('(2) the fund-house check with no IPS profile chosen: verdict and print agree', () => {
  const facts = (pct: number, engineBreach: boolean) => withDetail(book([{ key: 'H', cr: pct, house: 'H' }, { key: 'G', cr: 100 - pct, house: 'G' }]),
    { fundHouses: { capPct: 20, bookCr: 100, houses: [['H', pct, pct, engineBreach], ['G', 100 - pct, 100 - pct, true]] }, profile: null });
  const housesOver = (pct: number): string[] => {
    const r = CIO_B4.evaluate(facts(pct, pct > 20 + 1e-9));
    assert.equal(r.kind, 'findings');
    return (r as { findings: Array<{ figures: { kind: string; over?: Array<{ key: string }> } }> }).findings.filter((f) => f.figures.kind === 'house').flatMap((f) => f.figures.over!.map((o) => o.key));
  };
  test('a house at 20.00004% is inside the cap; at 20.004% and 20.006% above it, as printed (KI-550: judged at four decimals); G at 79.996% is above either way', () => {
    assert.deepEqual(housesOver(20.00004), ['G']);
    assert.deepEqual(housesOver(20.004), ['G', 'H']);
    assert.deepEqual(housesOver(20.006), ['G', 'H']);
    assert.deepEqual(housesOver(20), ['G'], 'exactly at the cap is inside');
    assert.equal(F.sharePctBeside(20.004, 20), '20.0040%');
    assert.equal(F.sharePctBeside(20.006, 20), '20.01%');
  });
  test('the check reads no breach flag of the overlap section: the one helper decides', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/tests/cio-b4.ts'), 'utf8');
    assert.match(src, /const breach = \(h: \{ pct: number \}\): boolean => aboveIpsMax\(h\.pct, cap!\);/);
  });
});

// ------------------------------------------------------------------------------------------------- (3) the single-scheme wording
//   (3) KI-544, review V-204 item 6: the IPS Single Scheme row reads the largest scheme in scope, its plans, options, folios and
//       holders added (CR-0024), and the CIO pages name that line. Book: HDFC Flexi Cap held by two clients, Rs 7 Cr each, Rs 14
//       Cr together (26.42% of Rs 53 Cr), while the largest single row is SBI Large Cap, Rs 12 Cr (22.64%). Before: the pages'
//       IPS facts named SBI Large Cap beside the row's 26.42%; after: HDFC Flexi Cap Fund(G), two holdings, on both dashboards,
//       and the new dashboard's IPS section, B5's line and the row agree on name and figure. The stale sentence "the IPS table
//       reads each holding line apart" is gone from the bank.
const ba = await import('../parity/cio-before-after.ts');
const { bookBytes } = await import('../fixtures/make-books.ts');
const { loadSheetJS } = await import('../helpers/sheetjs.ts');
const { cioRunOfState } = await import('../../app/src/ui/store.ts');
function twoRowBook() {
  const row = (n: number, client: string, name: string, cr: number, cat: string, amc: string) => ({
    client, name, cat, asset: 'Equity', folio: `W247-${n}`, amc, product: 'Mutual Funds', dist: 'Centricity',
    units: 1000 + n * 37, invested: Math.round(cr * 1e7 * 0.8), mv: Math.round(cr * 1e7), xirr: 12.1, bmxirr: 11.8, days: 1100, purchase: [2023, 11, 27] as [number, number, number],
  });
  return {
    id: 'w247-two-row-scheme', ipsProfile: 1, title: 'one scheme on two rows, the largest scheme but not the largest row', note: 'synthetic',
    book: [row(1, 'Sample Client A', 'HDFC Flexi Cap Fund(G)', 7, 'Flexi Cap Fund', 'HDFC'), row(2, 'Sample Client B', 'HDFC Flexi Cap Fund(G)', 7, 'Flexi Cap Fund', 'HDFC'),
      row(3, 'Sample Client A', 'SBI Large Cap Fund-Reg(G)', 12, 'Large Cap Fund', 'SBI'), row(4, 'Sample Client A', 'Axis Large Cap Fund-Reg(G)', 10, 'Large Cap Fund', 'Axis'),
      row(5, 'Sample Client B', 'Axis Flexi Cap Fund-Reg(G)', 10, 'Flexi Cap Fund', 'Axis'), row(6, 'Sample Client B', 'ICICI Pru Large Cap Fund(G)', 7, 'Large Cap Fund', 'ICICI Prudential')],
  };
}
describe('(3) the Single Scheme row is named after the line it reads, on both dashboards', () => {
  test('new dashboard: the IPS facts, the IPS section and B5 name HDFC Flexi Cap with the row\'s 26.42%', () => {
    const c = twoRowBook();
    const bytes = bookBytes(loadSheetJS(), c.book as never);
    const store = ba.storeOf(c as never, bytes);
    const r = cioRunOfState(store.get());
    assert.ok(r && !('why' in r));
    const { run, facts } = r as { run: { results: Array<{ kind: string; testId: string; findings?: Array<{ figures: Record<string, unknown> }> }> }; facts: { detail?: { ips?: { kind: string; v: { rows: Array<{ key: string; subject?: string | null; subjectHoldings?: number | null; actual: number | null }> } } } } };
    const row = facts.detail!.ips!.v.rows.find((x) => x.key === 'snScheme')!;
    assert.equal(row.subject, 'HDFC Flexi Cap Fund(G)');
    assert.equal(row.subjectHoldings, 2);
    assert.equal(Math.round(row.actual! * 100) / 100, 26.42);
    const b5 = run.results.find((x) => x.testId === 'CIO-B5')!;
    assert.equal(b5.kind, 'fired');
    const fig = b5.findings![0]!.figures as { largest: { label: string; pct: number }; ipsRowName: string; ipsRowOwn: boolean; ipsRowPct: number };
    assert.match(fig.largest.label, /HDFC Flexi Cap/);
    assert.equal(fig.ipsRowName, 'HDFC Flexi Cap Fund(G)');
    assert.equal(fig.ipsRowOwn, true);
    assert.ok(Math.abs(fig.largest.pct - fig.ipsRowPct) < 0.005, `${fig.largest.pct} against the row's ${fig.ipsRowPct}`);
  });
  test('the IPS section\'s own row names the same line (engine/ips.ts through views/ips-vm.ts)', async () => {
    const c = twoRowBook();
    const store = ba.storeOf(c as never, bookBytes(loadSheetJS(), c.book as never));
    const { ipsVMOf } = await import('../../app/src/views/ips-vm.ts');
    const s = store.get();
    const vm = ipsVMOf({ review: s.review!, lookthrough: s.lookthrough.result, choice: s.cost, erTable: null, profile: s.ipsProfile });
    const row = (vm as unknown as { rows: Array<{ key: string; particulars: string }> }).rows.find((x) => x.key === 'snScheme')!;
    assert.match(row.particulars, /HDFC Flexi Cap Fund\(G\) \(2 holdings\)/, row.particulars);
  });
  test('the bank no longer says the IPS table reads each holding apart; the summed sentences say what the row reads', () => {
    const b5 = phrasings('CIO-B5');
    const all = b5.flatMap((p) => p.sentences).join(' | ');
    assert.doesNotMatch(all, /each holding (?:line )?apart/);
    const sum = b5.find((p) => p.id === 'b5.c.alone.sum')!.sentences[1]!;
    const t = r(sum, { rows: 2, ipsName: 'X House', ipsPct: 12.34 });
    assert.equal(t, 'That adds its two holdings together; the IPS table\'s Single Scheme row reads the largest scheme with its plans, options, folios and holders added, X House, at 12.3%.');
  });
  test('current dashboard: the adapter names the line the IPS tab reads (getIPSData snSchemeOf), never the largest row', async () => {
    const { legacyFactsOf } = await import('../../app/src/insights/legacy-adapter.ts');
    const { runLive } = await import('../parity/both-live.ts');
    const { REFS } = await import('../parity/cio-both.ts');
    const c = twoRowBook();
    const live = await runLive({ id: c.id, base: bookBytes(loadSheetJS(), c.book as never), asOn: ba.AS_ON, family: 'Sample Family', plan: [] });
    const g = globalThis as never as Record<string, (m: unknown) => { profs: string[]; rows: never; actuals: never; snSchemeOf: { name: string; holdings: unknown[] } }>;
    const ips = g.getIPSData!(live.model);
    assert.equal(ips.snSchemeOf.name, 'HDFC Flexi Cap Fund(G)');
    const facts = legacyFactsOf({ model: live.model, familyModel: null, scopeKey: 'family', asOf: '2026-11-30', ref: (globalThis as never as { REFDATA: never }).REFDATA, stocks: REFS.stocks!, erTable: null,
      ips: { profileIdx: 1, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf }, cost: null } as never);
    const row = (facts.detail as { ips: { v: { rows: Array<{ key: string; subject?: string | null; subjectHoldings?: number | null }> } } }).ips.v.rows.find((x) => x.key === 'snScheme')!;
    assert.equal(row.subject, 'HDFC Flexi Cap Fund(G)');
    assert.equal(row.subjectHoldings, 2);
    assert.match(fs.readFileSync(path.join(REPO, 'tools/patches/2026-12-22-w247-cio-scheme-line.js'), 'utf8'), /actuals:I\.actuals, schemeLine:I\.snSchemeOf\|\|null\}/, 'the page hands the line to the adapter');
  });
});

// ------------------------------------------------------------------------------------------------- (4) small IPS differences
//   (4) review V-215 F2: on the Growth profile the parity book sweep-1 (family scope) costs about 117 basis points a year
//       against the 110 ceiling: the IPS section shows the cost row outside its limit while no CIO page discusses it (about
//       Rs 2.4 lakh a year, under the cost's materiality floor, which stays). The Data and methodology page now says
//       "One small difference from the IPS limits is shown in the IPS section and not discussed here."; on Balanced (the same
//       cost discussed as a breach, 42 above 75) it says nothing of the kind.
const { cioStage3OfState, createStore } = await import('../../app/src/ui/store.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { bookById } = await import('../parity/both-books.ts');
const { smallIpsDifferences } = await import('../../app/src/insights/pages-stage3.ts');
const { REFS: REFS4 } = await import('../parity/cio-both.ts');
function sweepOn(profile: number, ceiling?: number) {
  const b = bookById('sweep-1');
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: 'sweep-1-irr.xlsx', bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  store.dispatch({ type: 'ips-profile', profile });
  if (ceiling !== undefined) store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: ceiling } });
  const x = cioStage3OfState(store.get(), REFS4);
  assert.ok(x && !('why' in x), 'the stage 3 pages are drawn');
  return x as { pages: Array<{ id: string; text: { sections: Array<{ heading: string; items: Array<{ text: string }> }> } }>; facts: { detail?: { ips?: { kind: string; v: { rows: Array<{ key: string; breach: boolean; actual: number | null; max: number }> } } } } };
}
const SMALL = /small differences? from the IPS limits (?:is|are) shown in the IPS section and not discussed here\./;
describe('(4) a breach the CIO pages leave out for size is counted on the Data and methodology page', () => {
  test('sweep-1 against an own ceiling of 120: the cost row (120.43) is outside it, not discussed, and counted once', () => {
    const x = sweepOn(2, 120);
    const cost = x.facts.detail!.ips!.v.rows.find((r) => r.key === 'portCost')!;
    assert.equal(cost.max, 120);
    assert.equal(cost.breach, true, `the IPS section shows the cost row outside: ${cost.actual}`);
    const text = (id: string): string => x.pages.find((p) => p.id === id)!.text.sections.flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.doesNotMatch(text('points'), /ceiling/, 'no discussion point on the cost');
    const m = text('methodology');
    // W-247 round 3 (V-219 F4): one sentence keeps both facts, the count of the inputs not on file and the small difference
    assert.match(m, /In all, \d+ inputs are not on file, and one small difference from the IPS limits is shown in the IPS section and not discussed here\./, m);
    const items = x.pages.find((p) => p.id === 'methodology')!.text.sections.flatMap((s) => s.items);
    assert.ok(items.length <= 4, 'the page keeps to its four sentences');
  });
  test('sweep-1 on Balanced: the cost breach is discussed, so no such sentence', () => {
    const x = sweepOn(1);
    const m = x.pages.find((p) => p.id === 'methodology')!.text.sections.flatMap((s) => s.items.map((i) => i.text)).join(' ');
    assert.doesNotMatch(m, SMALL, m);
    assert.match(m, /In all, \d+ inputs are not on file\./, m);
  });
  test('the count: a breached row whose own test is under its floor counts; a material one or a positive does not', () => {
    const row = (key: string, breach: boolean) => ({ key, breach });
    const f = (testId: string, material: boolean, severity = 'watch') => ({ testId, material, severity, children: [] });
    const facts = (rows: unknown[]) => ({ detail: { ips: { kind: 'value', v: { rows } } } }) as never;
    const res = (fs: unknown[]) => [{ kind: 'fired', testId: 'x', findings: fs }] as never;
    assert.equal(smallIpsDifferences(facts([row('portCost', true)]), res([f('CIO-H2C', false)])), 1);
    assert.equal(smallIpsDifferences(facts([row('portCost', true)]), res([f('CIO-H2C', true, 'attention')])), 0);
    assert.equal(smallIpsDifferences(facts([row('portCost', false)]), res([f('CIO-H2C', false)])), 0);
    assert.equal(smallIpsDifferences(facts([row('portCost', true), row('snAMC', true)]), res([f('CIO-H2C', false), f('CIO-B4', false)])), 2);
    assert.equal(smallIpsDifferences(facts([row('modDur', true)]), res([f('CIO-I2', false)])), 0, 'the duration just over the band is printed for information');
  });
});

// ------------------------------------------------------------------------------------------------- (5) round 2, the arbitrage rule
//   Round 2 (on release/batch-4 7eabcbaa, CR-0027 round 4: arbitrage funds on the Debt row): on the arbitrage hard books H2 and
//   H5 (Conservative) and the parity book family-a (Balanced), on both dashboards, the Single Scheme row's name, its holdings and
//   its figure are the IPS row's own (the current page's getIPSData line, handed over by tools/patches/2026-12-22-w247-cio-scheme-line.js),
//   and the allocation item quotes each row's share as that row has it (no CIO figure against its IPS row).
const { HARD_BOOKS } = await import('../helpers/ips-hard-books.ts');
const { sharePct } = await import('../../app/src/insights/language/format.ts');
type Row5 = { key: string; subject?: string | null; subjectHoldings?: number | null; actual: number | null; breach: boolean };
function checkAllocation(results: Array<{ kind: string; testId: string; findings?: Array<{ figures: Record<string, unknown> }> }>, rows: Row5[], where: string): number {
  let n = 0;
  const e2 = results.find((r) => r.testId === 'CIO-E2');
  for (const f of e2?.findings ?? []) {
    const fig = f.figures as { out?: Array<{ key: string; pct: number }>; tightest?: { key: string; pct: number } | null };
    for (const x of [...(fig.out ?? []), ...(fig.tightest ? [fig.tightest] : [])]) {
      const row = rows.find((r) => r.key === x.key);
      assert.ok(row && row.actual !== null, `${where}: ${x.key} has an IPS row`);
      assert.equal(sharePct(x.pct), sharePct(row!.actual!), `${where}: ${x.key} quoted as its IPS row`);
      n++;
    }
  }
  return n;
}
describe('(5) round 2: the Single Scheme name and the allocation figures agree with the IPS rows under the arbitrage rule', () => {
  const CASES = [
    { id: 'H2', profile: 0, rows: HARD_BOOKS.H2 }, { id: 'H5', profile: 0, rows: HARD_BOOKS.H5 },
  ];
  for (const c of CASES) test(`${c.id}: both dashboards name the row's line with its figure; the allocation item quotes the rows`, async () => {
    const rc = { id: `w247-${c.id}`, ipsProfile: c.profile, title: c.id, note: 'synthetic', book: c.rows };
    const bytes = bookBytes(loadSheetJS(), c.rows as never);
    const store = ba.storeOf(rc as never, bytes);
    const r = cioRunOfState(store.get(), REFS4) as unknown as { run: { results: never }; facts: { detail: { ips: { v: { rows: Row5[] } } } } };
    const rows = r.facts.detail.ips.v.rows;
    const sn = rows.find((x) => x.key === 'snScheme')!;
    const b5 = (r.run.results as Array<{ testId: string; findings?: Array<{ figures: Record<string, unknown> }> }>).find((x) => x.testId === 'CIO-B5')!.findings![0]!.figures as { ipsRowName: string; ipsRowPct: number };
    assert.equal(b5.ipsRowName, sn.subject);
    assert.equal(b5.ipsRowPct, sn.actual);
    checkAllocation(r.run.results as never, rows, `${c.id} new`);
    // the current dashboard: its IPS tab's own line, through the page's own engine (the rebuilt bundle in index.html)
    const { runLive } = await import('../parity/both-live.ts');
    const live = await runLive({ id: rc.id, base: bytes, asOn: ba.AS_ON, family: 'Sample Family', plan: [] });
    const g = globalThis as never as Record<string, never> & { getIPSData: (m: unknown) => { profs: string[]; rows: never; actuals: Record<string, number | null>; snSchemeOf: { name: string; cmv: number; holdings: unknown[] } }; ENGINE: { insights: { run: (i: unknown) => { run: { results: never }; facts: { detail: { ips: { v: { rows: Row5[] } } } } } } } };
    const ips = g.getIPSData(live.model);
    const lr = g.ENGINE.insights.run({ model: live.model, familyModel: null, scopeKey: 'family', asOf: '2026-11-30', ref: g.REFDATA, stocks: REFS4.stocks!, erTable: g.MF_ER_TABLE ?? null,
      ips: { profileIdx: c.profile, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost: null });
    const lrows = lr.facts.detail.ips.v.rows;
    const lsn = lrows.find((x) => x.key === 'snScheme')!;
    assert.equal(lsn.subject, ips.snSchemeOf.name);
    assert.equal(lsn.subject, sn.subject, `${c.id}: the same line on both dashboards`);
    assert.equal(lsn.subjectHoldings, sn.subjectHoldings);
    assert.equal(sharePct(lsn.actual!), sharePct(sn.actual!));
    checkAllocation(lr.run.results as never, lrows, `${c.id} current`);
  });
  test('family-a (Balanced): the new dashboard names the row\'s line, with the figure B5 and the IPS row carry', () => {
    const store = (ba as unknown as { storeOf: never }) && createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    const b = bookById('family-a');
    store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: b.base }); store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */ store.dispatch({ type: 'as-on', day: b.asOn.day });
    if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: 'family-a-irr.xlsx', bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
    let scopes = 0;
    for (const sc of ['family', ...store.get().lookthrough.result!.scopes.map((s) => s.basis.key).filter((k) => k !== 'family')]) {
      store.dispatch({ type: 'scope-picked', key: sc });
      const r = cioRunOfState(store.get(), REFS4) as unknown as { run: { results: never }; facts: { detail: { ips: { v: { rows: Row5[] } } } } };
      const rows = r.facts.detail.ips.v.rows;
      const sn = rows.find((x) => x.key === 'snScheme')!;
      assert.ok(typeof sn.subject === 'string' && sn.subject.length > 0, `${sc}: named`);
      const b5 = (r.run.results as Array<{ testId: string; findings?: Array<{ figures: Record<string, unknown> }> }>).find((x) => x.testId === 'CIO-B5')!.findings![0]!.figures as { ipsRowName: string; ipsRowPct: number };
      assert.equal(b5.ipsRowName, sn.subject); assert.equal(b5.ipsRowPct, sn.actual);
      checkAllocation(r.run.results as never, rows, `family-a ${sc}`);
      scopes++;
    }
    assert.ok(scopes >= 3);
  });
});

// ------------------------------------------------------------------------------------------------- (6) round 3, V-219 F1
//   The review's liquid-fund book (Rs 50 Cr): 360 ONE Liquid Rs 8 + 7 Cr on two rows (the IPS Single Scheme row's line, 30.0%),
//   Axis Large Cap Rs 6 + 6 Cr (B5's line, 24.0%, liquid funds set aside). The summed sentence names the row's line, a liquid fund,
//   and the note on the liquid fund still prints: the guard is heard by the note's own words ("a liquid fund, held as cash"), never
//   by a fund's name. Before: the note was dropped on both dashboards. Both dashboards print the same.
const LIQ_BOOK = [{"client":"Sample Client A","name":"360 ONE Liquid Fund-Reg(G)","cat":"Liquid","asset":"Debt","folio":"V219-21","amc":"360 ONE","product":"Mutual Funds","dist":"Centricity","units":1777,"invested":64000000,"mv":80000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client B","name":"360 ONE Liquid Fund(G)","cat":"Liquid","asset":"Debt","folio":"V219-22","amc":"360 ONE","product":"Mutual Funds","dist":"Centricity","units":1814,"invested":56000000,"mv":70000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client A","name":"Axis Large Cap Fund-Reg(G)","cat":"Large Cap Fund","asset":"Equity","folio":"V219-23","amc":"Axis","product":"Mutual Funds","dist":"Centricity","units":1851,"invested":48000000,"mv":60000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client B","name":"Axis Large Cap Fund(G)","cat":"Large Cap Fund","asset":"Equity","folio":"V219-24","amc":"Axis","product":"Mutual Funds","dist":"Centricity","units":1888,"invested":48000000,"mv":60000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client A","name":"SBI Large Cap Fund-Reg(G)","cat":"Large Cap Fund","asset":"Equity","folio":"V219-25","amc":"SBI","product":"Mutual Funds","dist":"Centricity","units":1925,"invested":80000000,"mv":100000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client B","name":"HDFC Flexi Cap Fund-Reg(G)","cat":"Flexi Cap Fund","asset":"Equity","folio":"V219-26","amc":"HDFC","product":"Mutual Funds","dist":"Centricity","units":1962,"invested":64000000,"mv":80000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]},{"client":"Sample Client A","name":"Kotak Flexicap Fund-Reg(G)","cat":"Flexi Cap Fund","asset":"Equity","folio":"V219-27","amc":"Kotak","product":"Mutual Funds","dist":"Centricity","units":1999,"invested":40000000,"mv":50000000,"xirr":12.1,"bmxirr":11.8,"days":1100,"purchase":[2023,11,27]}];
const NOTE = '360 ONE Liquid is larger still but is a liquid fund, held as cash.';
const SUMMED_LIQ = /That adds its two holdings together; the IPS table's Single Scheme row reads the largest scheme with its plans, options, folios and holders added, 360 ONE Liquid Fund-Reg\(G\), at 30\.0%\./;
describe('(6) round 3, V-219 F1: a liquid fund named as the row\'s line keeps the liquid-fund note, on both dashboards', () => {
  test('the new dashboard and the current page print the name, the row\'s figure and the note; the IPS row agrees', async () => {
    const { printPage } = await import('../../app/src/insights/index.ts');
    const rc = { id: 'w247-liq', ipsProfile: 1, title: 'liquid', note: 'synthetic', book: LIQ_BOOK };
    const bytes = bookBytes(loadSheetJS(), LIQ_BOOK as never);
    const store = ba.storeOf(rc as never, bytes);
    const r = cioRunOfState(store.get(), REFS4) as unknown as { run: { text: { page1: never } }; facts: { detail: { ips: { v: { rows: Row5[] } } } } };
    const sn = r.facts.detail.ips.v.rows.find((x) => x.key === 'snScheme')!;
    assert.deepEqual([sn.subject, sn.subjectHoldings, sharePct(sn.actual!)], ['360 ONE Liquid Fund-Reg(G)', 2, '30.0%']);
    const t = printPage(r.run.text.page1);
    assert.match(t, SUMMED_LIQ, t);
    assert.ok(t.includes(NOTE), t);
    const { runLive } = await import('../parity/both-live.ts');
    const live = await runLive({ id: rc.id, base: bytes, asOn: ba.AS_ON, family: 'Sample Family', plan: [] });
    const g = globalThis as never as Record<string, never> & { getIPSData: (m: unknown) => { profs: string[]; rows: never; actuals: never; snSchemeOf: { name: string } }; ENGINE: { insights: { run: (i: unknown) => never; pagesText: (r: never) => string } } };
    const ips = g.getIPSData(live.model);
    const lr = g.ENGINE.insights.run({ model: live.model, familyModel: null, scopeKey: 'family', asOf: '2026-11-30', ref: g.REFDATA, stocks: REFS4.stocks!, erTable: g.MF_ER_TABLE ?? null,
      ips: { profileIdx: 1, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost: null });
    const lsn = (lr as { facts: { detail: { ips: { v: { rows: Row5[] } } } } }).facts.detail.ips.v.rows.find((x) => x.key === 'snScheme')!;
    assert.deepEqual([lsn.subject, lsn.subjectHoldings, sharePct(lsn.actual!)], ['360 ONE Liquid Fund-Reg(G)', 2, '30.0%']);
    const lt = g.ENGINE.insights.pagesText(lr);
    assert.match(lt, SUMMED_LIQ, lt);
    assert.ok(lt.includes(NOTE), lt);
  });
});
