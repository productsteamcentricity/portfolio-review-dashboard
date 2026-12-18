// covers: E-09 E-10 U-11 U-12 KI-367 M2.3
// The words of the two client look-through slots (app/src/views/client-upload-report.ts, plan M2.3 piece A15) on synthetic
// rows (tests/fixtures/make-client-uploads.ts): every list the readers return is shown (scale, read as fractions, over 100%,
// not read, spellings, rows skipped by reason with the hedge note), an uploaded-twice pair is said plainly, a name equal to an
// embedded scheme says which one the holding used, the engine's record key (" (*)") is never printed, a refusal shows the
// reader's sentence and details and keeps nothing; the bonds slot says, instrument by instrument, which holding uses it or why none does (W-188). The slot's markup
// (ui/components/client-upload-slot.tsx) prints every string as text: a scheme named like markup stays text.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { LoadedSoa } from '../../../app/src/ingest/soa-lookthrough.ts';
import type { LoadedBonds } from '../../../app/src/ingest/bonds.ts';
import type { HoldingLookthrough, ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import { readSoaLookthrough } from '../../../app/src/ingest/soa-lookthrough.ts';
import { readBonds } from '../../../app/src/ingest/bonds.ts';
import { withClientUploads } from '../../../app/src/engine/lookthrough/client-uploads.ts';
import type { LookthroughSources } from '../../../app/src/engine/lookthrough/provider.ts';
import {
  BOND_NOT_HELD_TEXT, BOND_TWICE_LINE, BONDS_RULE_TEXT, CLIENT_SLOT_HELP, SAME_NAME_TEXT, SOA_DATE_TEXT, TWICE_EXPLAINED, clientUploadSlotView, isTooLarge, tooLargeRefusal,
  type ClientSlotContext, type ClientSlotVM,
} from '../../../app/src/views/client-upload-report.ts';
import { BONDS_HEADER, SOA_HEADER, alphaRows, bondsFile, holdingCells, soaRow, twoRows } from '../../fixtures/make-client-uploads.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function soaLoaded(rows: unknown[][], percentCells?: Set<string>): LoadedSoa {
  const r = readSoaLookthrough(rows, percentCells);
  assert.ok(r.ok);
  return { fileName: 's.xlsx', bytes: 100, sha256: '0'.repeat(64), sheet: 'Statement', records: r.ok ? r.records : {}, report: r.ok ? r.report : (null as never) };
}
const SOURCES: LookthroughSources = { EQUITY_ANALYTICS: { Alpha: { pcls: 'PMS', mcap: { 'Mid Cap': 100 } } }, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: {}, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF: {}, asOn: {} };
const ctxOf = (soa: LoadedSoa, holdings: Array<{ id: string; name: string; key: string | null }> = []): ClientSlotContext => {
  const { sources: _s, ...merge } = withClientUploads(SOURCES, soa, null);
  const lt = { scopes: [], unassigned: {} as never, holdings: holdings.map((h) => ({ holdingId: h.id, provider: h.key ? 'soa-upload' : 'none', sourceKey: h.key, equity: h.key ? { weightPct: 100 } : null, debt: null }) as unknown as HoldingLookthrough) } as unknown as ReviewLookthrough;
  return { baseAccepted: true, merge, lookthrough: lt, lookthroughError: null, holdings: holdings.map((h) => ({ id: h.id as never, instrumentName: h.name })) };
};
const slot = (loaded: LoadedSoa | LoadedBonds | null, error: null | ReturnType<typeof tooLargeRefusal> = null) => ({ fileName: 'client file.xlsx', size: 2048, loaded, error });
const lines = (vm: ClientSlotVM, id: string): string[] | null => vm.notes.find((n) => n.id === id)?.lines ?? null;
const all = (vm: ClientSlotVM): string => JSON.stringify(vm);

describe('the PMS/AIF statement slot: every list of the reader', () => {
  const rows = [
    SOA_HEADER,
    ...alphaRows('Alpha'),
    ...twoRows('Gamma AIF Fraction', 0.25, 0.75),
    ...twoRows('Over AIF', 60, 70),
    ...twoRows('Odd AIF', 0.3, 0.3),
    soaRow({ cat: 'Mutual Fund', scheme: 'Kilo MF', company: 'Kilo Ltd.', hold: 100 }),
    soaRow({ cat: 'AIF', scheme: 'Over AIF', company: 'Hedge Leg', hold: -5 }),
    soaRow({ cat: 'AIF', scheme: 'Over AIF', company: '', hold: 5 }),
    ...twoRows('Near  AIF', 50, 50),
    ...twoRows('near aif', 40, 60),
  ];
  const loaded = soaLoaded(rows);
  const vm = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded, [{ id: 'h1', name: 'Alpha', key: 'Alpha (*)' }]));

  test('counts and rows skipped by reason, with the hedge note', () => {
    assert.deepEqual(lines(vm, 'counts'), [
      '7 schemes found on the sheet "Statement": 1 used by a holding of this review, 4 read but not used, 2 refused. 12 rows read into the schemes not refused.',
      '1 row skipped in the schemes not refused: no Corrected Name or Company Name.',
      '1 row skipped in the schemes not refused: Holding(%) zero or below (a negative row, such as a hedge, is left out, so its scheme is read gross).',
    ]);
  });
  test('how each scheme was read, the fractions list, over 100%, not read, spellings', () => {
    assert.deepEqual(lines(vm, 'scale'), [
      'Alpha: percent as typed.', 'Gamma AIF Fraction: fractions, each times 100.', 'Over AIF: percent as typed.', 'Near AIF: percent as typed.', 'near aif: percent as typed.',
    ]);
    assert.deepEqual(lines(vm, 'fractions'), ['Gamma AIF Fraction']);
    assert.equal(lines(vm, 'over-hundred'), null, 'B1: no "kept as typed, not rescaled" list');
    assert.deepEqual(lines(vm, 'not-100'), [
      'Over AIF: the rows add to 130.00%, more than 100%. On section 4 its market-cap mix is shares of that total (a row typed 70.00 reads 53.85), its sector mix is shares of its rows other than cash, and its company lines are as typed.',
    ]);
    assert.deepEqual(lines(vm, 'unreadable')!.map((l) => l.split(':')[0]), ['Odd AIF', 'Kilo MF']);
    assert.match(lines(vm, 'unreadable')![0]!, /cannot tell whether the weights are fractions or percent/);
    assert.match(lines(vm, 'unreadable')![1]!, /Product Category "Mutual Fund" is neither PMS nor AIF\.$/);
    assert.deepEqual(lines(vm, 'near-names'), ['"Near AIF", "near aif"']);
  });
  test('uploaded twice: said plainly, with how it differs from the spellings list; neither used', () => {
    assert.deepEqual(lines(vm, 'twice'), ['"Near AIF", "near aif"', TWICE_EXPLAINED]);
    assert.equal(vm.chip, 'In use, see the notes');
    assert.equal(vm.tone, 'warn');
  });
  test('a name equal to an embedded scheme: the holding used the uploaded one, said so; the key " (*)" is never printed', () => {
    assert.deepEqual(lines(vm, 'use'), [`Alpha (PMS): used by Alpha (the look-through's source for it: the uploaded statement). ${SAME_NAME_TEXT}`]);
    assert.ok(!all(vm).includes('(*)'), 'the engine\'s key is not shown');
    assert.deepEqual(lines(vm, 'unused')!.slice(0, 2), ['Gamma AIF Fraction', 'Over AIF']);
    assert.deepEqual(lines(vm, 'date'), [SOA_DATE_TEXT]);
    // W-95 (ticket check amendment 4): "date not stated" only with no typed date, no Valuation Date and no as-on date (ruled)
    assert.match(SOA_DATE_TEXT, /date not stated in the client statement.*none is typed in the box of this slot, the base file gives no Valuation Date and the review has no as-on date/);
    assert.ok(!SOA_DATE_TEXT.includes('house default') && !SOA_DATE_TEXT.includes('no other date stands in'));
  });
  test('no en or em dash in any string (D-029); the slot says which input it is not', () => {
    assert.ok(![0x2013, 0x2014].some((c) => all(vm).includes(String.fromCharCode(c))), 'no en or em dash');
    assert.match(CLIENT_SLOT_HELP.soa, /It is NOT the PMS\/AIF performance file/);
    assert.match(CLIENT_SLOT_HELP.bonds, /It is NOT the PMS\/AIF performance file/);
  });
});

describe('B1, B2: every scheme whose rows do not add to 100 says so, with a worked figure from the scheme', () => {
  const rows = [
    SOA_HEADER,
    soaRow({ scheme: 'Ninety PMS', company: 'Large One Ltd.', hold: 60, sector: 'Bank', mcap: 'Large Cap' }),
    soaRow({ scheme: 'Ninety PMS', company: 'Small One Ltd.', hold: 20, sector: 'IT', mcap: 'Small Cap' }),
    soaRow({ scheme: 'Ninety PMS', company: 'TREPS', hold: 10 }),
    soaRow({ scheme: 'Wide PMS', company: 'Large Two Ltd.', hold: 105, sector: 'Bank', mcap: 'Large Cap' }),
    soaRow({ scheme: 'Wide PMS', company: 'Small Two Ltd.', hold: 30, sector: 'IT', mcap: 'Small Cap' }),
    soaRow({ scheme: 'Wide PMS', company: 'TREPS', hold: 15 }),
    ...alphaRows('Alpha'),
  ];
  const loaded = soaLoaded(rows);
  const vm = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded));
  test('90 and 150 each get their line (60.00 typed reads 66.67; 105.00 reads 70.00); a scheme adding to 100 gets none', () => {
    assert.equal(loaded.records['Ninety PMS']!.mcap['Large Cap'], 66.6667, 'the share the reader gives, as section 4 shows it');
    assert.deepEqual(lines(vm, 'not-100'), [
      'Ninety PMS: the rows add to 90.00%. On section 4 its market-cap mix is shares of that total (a row typed 60.00 reads 66.67), its sector mix is shares of its rows other than cash, and its company lines are as typed.',
      'Wide PMS: the rows add to 150.00%, more than 100%. On section 4 its market-cap mix is shares of that total (a row typed 105.00 reads 70.00), its sector mix is shares of its rows other than cash, and its company lines are as typed.',
    ]);
    assert.ok(!all(vm).includes('not rescaled'));
  });
});

describe('W-63c G1: the worked figure says what was typed and how it was read, from the reader flag of the scheme', () => {
  const fmt = (scheme: string, a: number, b: number, c: number) => [
    soaRow({ cat: 'AIF', scheme, company: 'Large F Ltd.', hold: a, sector: 'Bank', mcap: 'Large Cap' }),
    soaRow({ cat: 'AIF', scheme, company: 'Small F Ltd.', hold: b, sector: 'IT', mcap: 'Small Cap' }),
    soaRow({ cat: 'AIF', scheme, company: 'TREPS', hold: c }),
  ];
  const rows = [SOA_HEADER, ...fmt('F90 AIF', 0.6, 0.2, 0.1), ...fmt('F150 AIF', 1.05, 0.3, 0.15), ...twoRows('Plain Frac AIF', 0.696, 0.3)];
  const cells = new Set([...holdingCells(rows, 'F90 AIF'), ...holdingCells(rows, 'F150 AIF')]);
  const loaded = soaLoaded(rows, cells);
  const vm = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded));
  const tail = ', its sector mix is shares of its rows other than cash, and its company lines are as typed.';
  test('percent-formatted cells adding to 0.9 and to 1.5; plain values read as fractions', () => {
    assert.deepEqual(loaded.report.readAsFractions, ['Plain Frac AIF']);
    assert.deepEqual(lines(vm, 'not-100'), [
      `F90 AIF: the rows add to 90.00%. On section 4 its market-cap mix is shares of that total (a row of 0.6 in a percent-formatted cell, read as 60.00%, reads 66.67)${tail}`,
      `F150 AIF: the rows add to 150.00%, more than 100%. On section 4 its market-cap mix is shares of that total (a row of 1.05 in a percent-formatted cell, read as 105.00%, reads 70.00)${tail}`,
      `Plain Frac AIF: the rows add to 99.60%. On section 4 its market-cap mix is shares of that total (a row typed 0.696, read as 69.60%, reads 69.88)${tail}`,
    ]);
  });
  test('a mixed scheme names no typed value: a row read as a percentage', () => {
    const mixed = [SOA_HEADER, soaRow({ cat: 'AIF', scheme: 'Mix AIF', company: 'One Ltd.', hold: 0.5, mcap: 'Large Cap' }), soaRow({ cat: 'AIF', scheme: 'Mix AIF', company: 'Two Ltd.', hold: 60, mcap: 'Small Cap' })];
    const l = soaLoaded(mixed, new Set(['1,' + SOA_HEADER.indexOf('Holding(%)')]));
    assert.equal(l.report.scale['Mix AIF'], 'mixed');
    assert.match(lines(clientUploadSlotView('soa', slot(l), ctxOf(l)), 'not-100')![0]!, /^Mix AIF: the rows add to 110\.00%, more than 100%\. On section 4 its market-cap mix is shares of that total \(a row read as 60\.00%, reads 54\.55\),/);
  });
});

describe('W-63c F1: a total that is not finite, or too large to print, is never printed as a figure', () => {
  for (const [hold, why] of [[1e308, 'it is not a finite number'], [2e300, 'it is too large to print as a percentage']] as const) {
    test(`rows of ${hold}: since W-73 the reader refuses the scheme; a record of such a weight reaching the slot another way still prints none (${why})`, () => {
      const l = soaLoaded([SOA_HEADER, ...twoRows('Huge AIF', hold, hold), ...alphaRows('Alpha')]);
      const vm = clientUploadSlotView('soa', slot(l), ctxOf(l));
      assert.equal(lines(vm, 'not-100'), null);
      assert.match(lines(vm, 'unreadable')![0]!, /^Huge AIF: its Holding\(%\) column adds to more than 1,000%/);
      assert.ok(!/Infinity|NaN|e\+/.test(JSON.stringify(vm)), JSON.stringify(vm.notes));
      // the guard of the not-100 line, on a record built by hand (the reader no longer returns one)
      const forced: LoadedSoa = { ...l, records: { ...l.records, 'Huge AIF': { ...l.records['Alpha']!, weight: hold * 2 } } };
      const f = clientUploadSlotView('soa', slot(forced), ctxOf(forced));
      assert.deepEqual(lines(f, 'not-100'), [`Huge AIF: the rows' total could not be stated: ${why}, so no worked figure is given; check the Holding(%) column.`]);
      assert.ok(!/Infinity|NaN|e\+/.test(JSON.stringify(f)), JSON.stringify(f.notes));
    });
  }
});

describe('the slot states', () => {
  const loaded = soaLoaded([SOA_HEADER, ...alphaRows('Alpha')]);
  test('B3: the chip is true: used by no holding, used and clean, used with others not used', () => {
    const none = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded));
    assert.deepEqual([none.chip, none.tone], ['Read, not used by any holding', 'warn']);
    const used = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded, [{ id: 'h1', name: 'Alpha', key: 'Alpha (*)' }]));
    assert.deepEqual([used.chip, used.tone], ['In use', 'ok']);
    const two = soaLoaded([SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Beta AIF Percent', 25, 75)]);
    const some = clientUploadSlotView('soa', slot(two), ctxOf(two, [{ id: 'h1', name: 'Alpha', key: 'Alpha (*)' }]));
    assert.deepEqual([some.chip, some.tone], ['In use, see the notes', 'warn']);
    const noLt = clientUploadSlotView('soa', slot(loaded), { ...ctxOf(loaded), lookthrough: null });
    assert.equal(noLt.chip, 'Read, not used by any holding');
  });
  test('without an accepted review: disabled with the reason', () => {
    const vm = clientUploadSlotView('soa', null, { ...ctxOf(loaded), baseAccepted: false });
    assert.equal(vm.chip, 'Base file first');
    assert.match(vm.disabledReason!, /^Accept a base file first/);
  });
  test('refused: the reader\'s sentence and details, nothing kept', () => {
    const vm = clientUploadSlotView('soa', slot(null, { refused: true, reason: 'no-records', message: 'no scheme could be read', detail: ['Odd: a  reason'] }), ctxOf(loaded));
    assert.deepEqual(vm.refusal, { sentence: 'Refused: no scheme could be read.', details: ['Odd: a reason'], kept: 'Nothing of the file is kept.' });
    assert.equal(vm.notes.length, 0);
  });
  test('the size limit is checked before reading, with the reader\'s own sentence', () => {
    assert.equal(isTooLarge(40 * 1024 * 1024), false);
    assert.equal(isTooLarge(40 * 1024 * 1024 + 1), true);
    assert.equal(tooLargeRefusal(41943041).message, 'the file is 41943041 bytes, above the limit of 41943040');
  });
  test('no look-through data: the statement is said not used', () => {
    const vm = clientUploadSlotView('soa', slot(loaded), { ...ctxOf(loaded), merge: null, lookthrough: null });
    assert.deepEqual(lines(vm, 'use'), ['The page carries no look-through data, so the statement is not used.']);
  });
});

describe('W-63b C3: safe text, and a merge that failed', () => {
  test('control, direction and zero-width characters are taken out; a very long file name is cut (W-63b C3, W-63c)', () => {
    const ch = (...codes: number[]): string => String.fromCharCode(...codes);
    // every code point the slot takes out: C0 (not the whitespace ones), DEL and C1, the Arabic letter mark, the zero-width
    // characters and direction marks, the bidi embeddings, overrides and isolates, the word joiner, the BOM
    const all = [0x00, 0x07, 0x1f, 0x7f, 0x9f, 0x061c, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202e, 0x2060, 0x2066, 0x2069, 0xfeff];
    const bad = ch(...all);
    const loaded = soaLoaded([SOA_HEADER, ...alphaRows(`Al${ch(0x202e)}pha${ch(0x07)}`)]);
    const vm = clientUploadSlotView('soa', { ...slot(loaded), fileName: `x${bad}${'a'.repeat(5000)}.xlsx` }, ctxOf(loaded));
    const shown = [vm.status!, ...vm.notes.flatMap((n) => n.lines)].join(' ');
    for (const c of all) assert.ok(!shown.includes(ch(c)), `U+${c.toString(16).padStart(4, '0')} is taken out`);
    assert.ok(vm.status!.length < 200, `cut: ${vm.status!.length}`);
    assert.match(vm.status!, /^Read, not used by any holding\. xa{100,}\.\.\. \(5006 characters\), 2\.0 KB\.$/);
    assert.deepEqual(lines(vm, 'scale'), ['Alpha: percent as typed.']);
    const named = clientUploadSlotView('soa', { ...slot(loaded), fileName: `a${ch(0x200b)}b${ch(0xfeff)}c${ch(0x061c)}.xlsx` }, ctxOf(loaded));
    assert.match(named.status!, /\. abc\.xlsx, 2\.0 KB\.$/);
  });
  test('the merge threw: the upload could not be used, and why (never "no look-through data")', () => {
    const loaded = soaLoaded([SOA_HEADER, ...alphaRows('Alpha')]);
    const vm = clientUploadSlotView('soa', slot(loaded), { ...ctxOf(loaded), merge: null, mergeError: 'boom' });
    assert.deepEqual(lines(vm, 'use'), ['The upload could not be used: the look-through could not take it (boom).']);
  });
  test('the help says a large file takes a while', () => {
    assert.match(CLIENT_SLOT_HELP.soa, /A large file can take a while to check; the page waits until it is done\.$/);
  });
});

describe('the direct-bonds slot', () => {
  test('W-188: the counts, the blank-allocation default, and instrument by instrument what is used and why not', () => {
    const r = readBonds([...bondsFile(), ['Echo NCD', null, 'AA', 'Echo Ltd'], ['echo ncd', 50, 'AA', 'Echo Ltd'], ['', 10, 'AA', 'X']]);
    assert.ok(r.ok);
    const b: LoadedBonds = { fileName: 'b.xlsx', bytes: 10, sha256: '0'.repeat(64), sheet: 'Bonds', records: r.ok ? r.records : {}, report: r.ok ? r.report : (null as never) };
    const vm = clientUploadSlotView('bonds', slot(b), ctxOf(soaLoaded([SOA_HEADER, ...alphaRows('Alpha')])));
    assert.equal(vm.chip, 'Read, not used by any holding');
    assert.deepEqual(lines(vm, 'counts'), [
      '5 instruments read, 6 rows used, from the sheet "Bonds" (the simple bonds layout).',
      '1 row skipped: no Instrument Name.',
      '1 instrument with a single row and a blank % Allocation read as 100.',
    ]);
    assert.deepEqual(lines(vm, 'near-names'), ['"Echo NCD", "echo ncd"']);
    // the merge of this context has no bonds file: every instrument is "not held" (the twice rule is the engine's, below)
    assert.deepEqual(lines(vm, 'use'), [...Object.keys(b.records).map((k) => `${k}: ${BOND_NOT_HELD_TEXT}`), BONDS_RULE_TEXT]);
    assert.doesNotMatch(all(vm), /not yet used|engine|KI-/);
  });

  test('W-188: a used instrument names its holding, says a row total other than 100; one name twice: neither is used', () => {
    const r = readBonds([BONDS_HEADER, ['Golf NCD 2031', 60, 'AAA', 'Golf Ltd'], ['Golf NCD 2031', 30, 'AA', 'Golf Ltd'], ['India NCD', 0.6, 'AAA', 'India Ltd'], ['India NCD', 0.4, 'AA', 'India Ltd'], ['Hotel NCD', 100, 'AAA', 'Hotel Ltd'], ['HOTEL  NCD', 100, 'AA', 'Hotel Ltd']]);
    assert.ok(r.ok);
    const b: LoadedBonds = { fileName: 'b.xlsx', bytes: 10, sha256: '0'.repeat(64), sheet: 'Bonds', records: r.ok ? r.records : {}, report: r.ok ? r.report : (null as never) };
    const { sources: _s, ...merge } = withClientUploads(SOURCES, null, { records: b.records, report: b.report });
    const lt = { scopes: [], unassigned: {} as never, holdings: [{ holdingId: 'h1', provider: 'bonds-upload', sourceKey: 'Golf NCD 2031', equity: null, debt: { weightPct: 100 } }, { holdingId: 'h2', provider: 'bonds-upload', sourceKey: 'India NCD', equity: null, debt: { weightPct: 100 } }] as unknown as HoldingLookthrough[] } as unknown as ReviewLookthrough;
    const vm = clientUploadSlotView('bonds', slot(b), { baseAccepted: true, merge, lookthrough: lt, lookthroughError: null, holdings: [{ id: 'h1' as never, instrumentName: 'Golf NCD 2031' }, { id: 'h2' as never, instrumentName: 'India NCD' }] });
    assert.equal(vm.chip, 'In use, see the notes');
    assert.deepEqual(lines(vm, 'use'), [
      'Golf NCD 2031: used by Golf NCD 2031. Its rows add to 90.00%, so each row is read as a share of that total.',
      'India NCD: used by India NCD.', // typed as fractions: no word of a total of 1%
      `Hotel NCD: ${BOND_TWICE_LINE}`, `HOTEL NCD: ${BOND_TWICE_LINE}`, BONDS_RULE_TEXT,
    ]);
  });
});

describe('the slot markup prints text, never markup', () => {
  test('a scheme named like markup stays text', async () => {
    const m = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'client-upload-slot.tsx'));
    const Body = m['ClientUploadSlotBody'] as (p: unknown) => unknown;
    const loaded = soaLoaded([SOA_HEADER, ...alphaRows('<img src=x onerror=alert(1)>')]);
    const vm = clientUploadSlotView('soa', slot(loaded), ctxOf(loaded));
    const out = render(Body({ vm, inputKey: '0:0', inputRef: undefined, onPick: () => {}, onRemove: () => {} }));
    assert.match(out.text, /<img src=x onerror=alert\(1\)>: percent as typed\./);
    assert.ok(!out.elements.some((e) => e.startsWith('img')), 'no element made from the text');
    assert.ok(!out.elements.some((e) => e.endsWith(' style')), 'no inline style');
    assert.match(out.byId.get('client-soa-help') ?? '', /NOT the PMS\/AIF performance file/);
  });
  test('C1: the outcome is inside the role=status region: the chip word, and the sentence of a refusal', async () => {
    const m = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'client-upload-slot.tsx'));
    const Body = m['ClientUploadSlotBody'] as (p: unknown) => unknown;
    const loaded = soaLoaded([SOA_HEADER, ...alphaRows('Alpha')]);
    const ok = render(Body({ vm: clientUploadSlotView('soa', slot(loaded), ctxOf(loaded)), inputKey: '0', inputRef: undefined, onPick: () => {}, onRemove: () => {} }));
    assert.equal(ok.byId.get('client-soa-status'), 'Read, not used by any holding. client file.xlsx, 2.0 KB.');
    const bad = render(Body({ vm: clientUploadSlotView('soa', slot(null, tooLargeRefusal(41943041)), ctxOf(loaded)), inputKey: '0', inputRef: undefined, onPick: () => {}, onRemove: () => {} }));
    assert.equal(bad.byId.get('client-soa-status'), 'Refused. client file.xlsx, 2.0 KB. Refused: the file is 41943041 bytes, above the limit of 41943040.');
  });
});
