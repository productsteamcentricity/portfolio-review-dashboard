// covers: U-26 E-40 D-029 D-039
// The overlap of section 4 as a PNG picture (views/overlap-image.ts, ui/components/overlap-download.tsx; the live page's
// overlapCanvas and downloadOvImage): the picture's text list against the view-model it is drawn from (title, scope, data
// date, threshold, every fund's number and name, every cell's figure, the legend, the preview marker on the preview channel
// only), a name longer than its column wrapped and never cut off, no picture without a pair (fewer than two funds ticked, or
// none at the threshold) with the reason beside the button, the export gate (aria-disabled with the gate's reasons), the
// button reached by the keyboard (a native button), the file name by the rules of the other downloads, and the drawing on a
// recorded context at twice the size. Synthetic fund names only.
//
// Known answers by hand: 3 funds, pair (a, b) at (10 * (a + b + 1))%: (0, 1) 20.00%, (0, 2) 30.00%, (1, 2) 40.00%; at a
// threshold of 35% one pair (1, 2) is at or above it, at 50% none.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { OverlapFund, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { OverviewVM } from '../../../app/src/views/overview-vm.ts';
import { buildOverlapVM, HEAT_LEGEND, type OverlapHolding } from '../../../app/src/views/overlap.ts';
import {
  HEAT_COLOURS, IMAGE_CAPTION, IMAGE_SCALE, IMAGE_TITLE, imageScale, imageTexts, overlapImageLayout, overlapImageUnavailable, wrapText, type Measure,
} from '../../../app/src/views/overlap-image.ts';
import { overlapImageFileName } from '../../../app/src/views/labels.ts';
import { PREVIEW_MARKER } from '../../../app/src/views/overview.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';

const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
const D = await loadTsx(path.join(REPO, 'app/src/ui/components/overlap-download.tsx')) as {
  OverlapDownloadView: (p: unknown) => unknown;
  drawImage: (ctx: unknown, layout: unknown, scale: number) => void;
  OVERLAP_DOWNLOAD_LABEL: string;
};

const prov = { sources: ['test'], method: 'by hand' };
const NO_DATE: Value<DayNumber> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the embedded data records no as-on date for this block' };
/** A measure by hand: 6 pixels a character, whatever the font. */
const measure: Measure = (t) => [...t].length * 6;

function hand(n: number, name: (i: number) => string = (i) => `Fund ${i + 1} Synthetic Flexi Cap Fund`): { result: OverlapResult; holdings: OverlapHolding[] } {
  const holdings: OverlapHolding[] = Array.from({ length: n }, (_, i) => ({
    id: `h${i}` as HoldingId, instrumentName: name(i), assetClass: 'Equity', product: 'Mutual Funds', categoryLabel: 'Flexi Cap',
    clientId: null, clientLabel: null, distributorId: null, distributorLabel: null,
  }));
  const funds: OverlapFund[] = holdings.map((h, i) => ({
    index: i, sourceKey: h.instrumentName, label: h.instrumentName, provider: 'equity-vendor', asOn: NO_DATE,
    holdingIds: [h.id], clientIds: [], distributorIds: [], cmv: present(1, 'cr', prov), companies: 10,
    listedPct: present(100, 'pct', prov), weightPct: present(1, 'pct', prov), hybrid: false,
  }));
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push({ a, b, pct: present(10 * (a + b + 1), 'pct', prov), commonCompanies: 3 });
  return { result: { funds, pairs, unavailable: null, notCovered: [] }, holdings };
}
function vmOf(x: ReturnType<typeof hand>, thresholdPct: number, selected: number[] | null = null) {
  const all = x.result.funds.map((f) => f.index);
  return buildOverlapVM({ result: x.result, holdings: x.holdings, selection: selectOverlap(x.result, { selected: selected ?? all, thresholdPct }) });
}
const overview = (channel: 'preview' | 'release'): OverviewVM => ({ meta: { familyLabel: 'Sample Family', asOnDay: ymdToDay(2026, 11, 30), channel, previewMarker: channel === 'preview' ? PREVIEW_MARKER : null } }) as unknown as OverviewVM;
const OPEN = { blocking: 0, highOpen: 0, canExport: true, reasons: [] };

describe('the overlap picture: its texts are the view-model\'s', () => {
  test('title, scope, caption, data date, threshold, header numbers, names, every cell, legend; the marker on the preview channel only', () => {
    const vm = vmOf(hand(3), 35);
    const layout = overlapImageLayout(vm, { scopeLabel: 'Family', marker: PREVIEW_MARKER }, measure)!;
    const t = imageTexts(layout);
    const of = (role: string) => t.filter((x) => x.role === role).map((x) => x.text);
    assert.deepEqual(of('title'), [IMAGE_TITLE]);
    assert.deepEqual(of('scope'), ['Family']);
    assert.equal(of('caption').join(' '), IMAGE_CAPTION);
    assert.equal(of('as-on').join(' '), vm.asOn);
    assert.deepEqual(of('threshold'), ['Pairs at or above 35.00%']);
    assert.deepEqual(of('header'), ['Fund', '1', '2', '3']);
    assert.deepEqual(of('name'), vm.matrix.fundIndexes.map((i) => `${vm.funds[i]!.number}. ${vm.funds[i]!.label}`));
    // every cell as the screen prints it, row by row: the diagonal 100.00%, the pairs by hand 20, 30, 40
    assert.deepEqual(of('cell'), vm.matrix.cells.flat().map((c) => (c.figure ? c.figure.display.text : c.text)));
    assert.deepEqual(of('cell'), ['100.00%', '20.00%', '30.00%', '20.00%', '100.00%', '40.00%', '30.00%', '40.00%', '100.00%']);
    assert.deepEqual(of('legend'), HEAT_LEGEND.map((e) => e.label));
    assert.deepEqual(of('marker'), [PREVIEW_MARKER]);
    const release = imageTexts(overlapImageLayout(vm, { scopeLabel: 'Family', marker: null }, measure)!);
    assert.equal(release.filter((x) => x.role === 'marker').length, 0, 'no marker on the release channel');
    // the heat colours are the screen's bands, from the page's palette
    const fills = layout.ops.filter((o) => o.kind === 'rect').map((o) => (o as { fill: string }).fill);
    for (const c of vm.matrix.cells.flat()) assert.ok(fills.includes(HEAT_COLOURS[c.heat].fill), `${c.heat} drawn`);
    assert.equal(HEAT_COLOURS.self.fill, '#000000');
    for (const x of t) assert.doesNotMatch(x.text, /[–—]/, 'no en or em dash');
  });

  test('a name longer than its column wraps onto more lines, never cut off', () => {
    const long = (i: number) => `Fund ${i + 1} Synthetic Extraordinarily Long Named Multi Asset Allocation Opportunities Fund Direct Plan Growth Option`;
    const vm = vmOf(hand(2, long), 0);
    const names = imageTexts(overlapImageLayout(vm, { scopeLabel: 'Family', marker: null }, measure)!).filter((x) => x.role === 'name').map((x) => x.text);
    assert.ok(names.length > 2, 'more lines than funds');
    assert.equal(names.join(' '), `1. ${long(0)} 2. ${long(1)}`, 'every word kept, in order');
    for (const l of names) assert.ok(measure(l, '') <= 300 - 12, `"${l}" fits the column`);
    // a word wider than the line is broken by characters, nothing dropped
    const w = wrapText('Abcdefghijklmnopqrstuvwxyz', 60, '', measure);
    assert.deepEqual(w, ['Abcdefghij', 'klmnopqrst', 'uvwxyz']);
  });

  test('no picture without a pair: fewer than two funds ticked, or none at the threshold; the reason given', () => {
    assert.equal(overlapImageUnavailable(vmOf(hand(3), 35)), null);
    assert.match(overlapImageUnavailable(vmOf(hand(3), 35, [0]))!, /^Tick at least two funds/);
    assert.equal(overlapImageUnavailable(vmOf(hand(3), 50)), 'No pair of the funds ticked is at or above 50.00%: lower the threshold to download the overlap.');
    assert.equal(overlapImageLayout(vmOf(hand(3), 50), { scopeLabel: 'Family', marker: null }, measure), null);
    assert.equal(overlapImageUnavailable(vmOf(hand(3), 0)), null, 'at 0% every pair is at or above');
  });

  test('drawn at twice the size; a picture past the canvas limits is drawn smaller or refused', () => {
    const layout = overlapImageLayout(vmOf(hand(3), 0), { scopeLabel: 'Family', marker: null }, measure)!;
    assert.equal(imageScale(layout), IMAGE_SCALE);
    assert.equal(IMAGE_SCALE, 2);
    assert.equal(imageScale({ ...layout, width: 25_600, height: 1000 }), 1.25);
    assert.equal(imageScale({ ...layout, width: 40_000, height: 1000 }), null);
    assert.equal(imageScale({ ...layout, width: 25_000, height: 25_000 }), null, 'past the area limit');
    const calls: string[] = [];
    const ctx = {
      font: '', fillStyle: '' as unknown, textAlign: '', textBaseline: '',
      fillRect: () => undefined,
      fillText: (s: string) => { calls.push(s); },
      setTransform: (a: number, _b: number, _c: number, d: number) => { calls.unshift(`scale ${a} ${d}`); },
    };
    D.drawImage(ctx, layout, 2);
    assert.equal(calls[0], 'scale 2 2');
    assert.deepEqual(calls.slice(1), imageTexts(layout).map((x) => x.text), 'every text of the list is drawn, in order');
    assert.match(ctx.font, /Cambria/);
  });
});

describe('the button: the export gate, the reason, the file name, the keyboard', () => {
  const view = (p: Record<string, unknown>) => render({ type: D.OverlapDownloadView, props: { busy: false, problem: null, onClick: () => undefined, ...p } });
  const elements = (p: Record<string, unknown>) => {
    const out: { tag: string; props: Record<string, unknown> }[] = [];
    const walk = (n: unknown): void => {
      if (n === null || n === undefined || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      const v = n as { type: unknown; props: Record<string, unknown> };
      if (typeof v.type === 'function') return walk((v.type as (q: unknown) => unknown)(v.props));
      if (typeof v.type === 'string') out.push({ tag: v.type, props: v.props });
      walk(v.props.children);
    };
    walk({ type: D.OverlapDownloadView, props: { busy: false, problem: null, onClick: () => undefined, ...p } });
    return out;
  };

  test('open: the button and the file name, named by the rules of the other downloads', () => {
    const vm = vmOf(hand(3), 35);
    const name = overlapImageFileName(overview('preview'), null);
    assert.equal(name, 'Sample_Family_Overlap_Matrix_2026-11-30_PREVIEW.png');
    assert.equal(overlapImageFileName(overview('release'), 'Client_2'), 'Sample_Family_Overlap_Matrix_Client_2_2026-11-30.png');
    const r = view({ gate: OPEN, fileName: name, vm });
    assert.equal(r.byId.get('overlap-download'), D.OVERLAP_DOWNLOAD_LABEL);
    assert.equal(r.byId.get('overlap-download-why'), `File: ${name}.`);
    const btn = elements({ gate: OPEN, fileName: name, vm }).find((e) => e.props.id === 'overlap-download')!;
    // a native button: Enter and Space press it; type button, never a submit
    assert.equal(btn.tag, 'button');
    assert.equal(btn.props.type, 'button');
    assert.equal(btn.props['aria-disabled'], undefined);
    let clicked = 0;
    const live = elements({ gate: OPEN, fileName: name, vm, onClick: () => { clicked += 1; } }).find((e) => e.props.id === 'overlap-download')!;
    (live.props.onClick as () => void)();
    assert.equal(clicked, 1);
  });

  test('closed by the gate: aria-disabled, the gate\'s reasons beside it, a click does nothing', () => {
    const vm = vmOf(hand(3), 35);
    const gate = { blocking: 1, highOpen: 0, canExport: false, reasons: ['1 Blocking result is open.'] };
    const r = view({ gate, fileName: 'x.png', vm });
    assert.equal(r.byId.get('overlap-download-why'), 'Exports are blocked until these are resolved: 1 Blocking result is open.');
    let clicked = 0;
    const btn = elements({ gate, fileName: 'x.png', vm, onClick: () => { clicked += 1; } }).find((e) => e.props.id === 'overlap-download')!;
    assert.equal(btn.props['aria-disabled'], 'true');
    assert.equal(btn.props['aria-describedby'], 'overlap-download-why');
    (btn.props.onClick as () => void)();
    assert.equal(clicked, 0);
    // no overview view-model (no review): closed too
    assert.equal(elements({ gate: OPEN, fileName: null, vm }).find((e) => e.props.id === 'overlap-download')!.props['aria-disabled'], 'true');
  });

  test('no pair at the threshold: said beside the button, no file', () => {
    const vm = vmOf(hand(3), 50);
    const r = view({ gate: OPEN, fileName: 'x.png', vm });
    assert.equal(r.byId.get('overlap-download-none'), 'No pair of the funds ticked is at or above 50.00%: lower the threshold to download the overlap.');
    let clicked = 0;
    const btn = elements({ gate: OPEN, fileName: 'x.png', vm, onClick: () => { clicked += 1; } }).find((e) => e.props.id === 'overlap-download')!;
    assert.equal(btn.props['aria-disabled'], 'true');
    (btn.props.onClick as () => void)();
    assert.equal(clicked, 0);
  });
});
