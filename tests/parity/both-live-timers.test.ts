// covers: U-17 (test harness of the current page, tests/parity/both-live.ts)
// The current page schedules work for later: loadModel ends with a scroll to the top 120 ms after the page is drawn. runLive
// gives the page a stand-in for the browser (document, scrollTo and the rest) and takes it away again, so nothing the page
// scheduled may still be waiting when runLive returns: it would run without its page, after the test that started it. Here the
// page's timers are made late (each fires 1.5 seconds after its own delay), so a run is always over before them unless it waits.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { runLive } from './both-live.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

test('runLive waits for the work the page scheduled: no timer of the page outlives the run', async () => {
  const g = globalThis as Any;
  const own = g.setTimeout, before = g.scrollTo;
  const late: Array<{ ms: number; fired: boolean; scroll: string }> = [];
  g.setTimeout = (f: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => {
    if (!((ms ?? 0) >= 100)) return own(f, ms, ...a);
    const t = { ms: ms!, fired: false, scroll: '' };
    late.push(t);
    return own(() => { t.fired = true; t.scroll = typeof g.scrollTo; if (t.scroll === 'function') f(...a); }, ms! + 1500);
  };
  const wrapped = g.setTimeout;
  try {
    const base = bookBytes(loadSheetJS(), [bookRow({ name: 'Aditya Birla SL Large Cap Fund-Reg(G)', asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv: 1e9, folio: 'W258-1' })]);
    const run = await runLive({ id: 'w258', base, asOn: { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number }, family: 'Sample Family', plan: [] });
    assert.deepEqual(run.errors, []);
    assert.ok(late.some((t) => t.ms === 120), 'the page scheduled its scroll');
    assert.deepEqual(late.filter((t) => !t.fired), [], 'nothing of the page is still waiting');
    assert.ok(late.every((t) => t.scroll === 'function'), 'the page\'s work ran with the page\'s stand-ins in place');
    assert.equal(g.setTimeout, wrapped, 'the timers are handed back as they were');
    assert.equal(g.scrollTo, before);
  } finally { g.setTimeout = own; }
});

test('a page timer that never ends does not hold the run for ever: it stops by name (V-226 F9)', async () => {
  const g = globalThis as Any;
  const own = g.setTimeout;
  // the page's scroll comes back only after a minute
  g.setTimeout = (f: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => own(f, ms === 120 ? 60_000 : ms, ...a);
  const wrapped = g.setTimeout, before = g.document;
  try {
    const base = bookBytes(loadSheetJS(), [bookRow({ name: 'Aditya Birla SL Large Cap Fund-Reg(G)', asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv: 1e9, folio: 'W266-1' })]);
    await assert.rejects(runLive({ id: 'w266', base, asOn: { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number }, family: 'Sample Family', plan: [], timerCapMs: 200 }), /a timer of the page was still waiting after 200 ms \(book w266\)/);
    assert.equal(g.setTimeout, wrapped, 'the timers are handed back as they were');
    assert.equal(g.document, before);
  } finally { g.setTimeout = own; }
});
