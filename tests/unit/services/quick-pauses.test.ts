// covers: E-117 AC-20 (both deck downloads and the Screener pack intake: the zip library pauses without the 4 ms wait, D228)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { withQuickPauses } from '../../../app/src/services/quick-pauses.ts';

/** Timers of a browser: a 0 ms pause takes 4 ms; every call is counted. */
function slowTimers() {
  const calls = { zero: 0, long: 0 };
  const own = {
    setTimeout: ((f: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => { if (ms) calls.long++; else calls.zero++; return setTimeout(f, Math.max(4, ms ?? 0), ...a); }) as unknown as typeof setTimeout,
    clearTimeout: ((id: ReturnType<typeof setTimeout>) => clearTimeout(id)) as unknown as typeof clearTimeout,
  };
  return { g: { ...own, MessageChannel }, own, calls };
}

describe('quick pauses while the zip library works', () => {
  test('0 ms pauses run in order with their arguments and never through the browser timer; a longer one does', async () => {
    const { g, own, calls } = slowTimers();
    const seen: unknown[] = [];
    const out = await withQuickPauses(async () => {
      g.setTimeout((x: unknown) => seen.push(x), 0, 'a');
      g.setTimeout(() => seen.push('b'));
      await new Promise<void>((r) => g.setTimeout(r, 5));
      for (let i = 0; i < 2000; i++) await new Promise<void>((r) => g.setTimeout(r, 0));
      return 7;
    }, g);
    assert.equal(out, 7);
    assert.deepEqual(seen, ['a', 'b']);
    assert.deepEqual(calls, { zero: 0, long: 1 });
    assert.equal(g.setTimeout, own.setTimeout, 'the own timer is back');
    assert.equal(g.clearTimeout, own.clearTimeout);
  });

  test('a cleared pause does not run; its neighbour does', async () => {
    const { g } = slowTimers();
    const seen: string[] = [];
    await withQuickPauses(async () => {
      const id = g.setTimeout(() => seen.push('cleared'), 0);
      g.setTimeout(() => seen.push('kept'), 0);
      g.clearTimeout(id);
      await new Promise<void>((r) => g.setTimeout(r, 0));
    }, g);
    assert.deepEqual(seen, ['kept']);
  });

  test('an error puts the own timers back; a pause still waiting at the end runs all the same', async () => {
    const { g, own } = slowTimers();
    let late = false;
    await assert.rejects(withQuickPauses(async () => { g.setTimeout(() => { late = true; }, 0); throw new Error('no deck'); }, g), /no deck/);
    assert.equal(g.setTimeout, own.setTimeout);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(late, true);
  });

  test('two at once: the own timers are back when the last one ends', async () => {
    const { g, own } = slowTimers();
    let go: () => void = () => undefined;
    const first = withQuickPauses(() => new Promise<void>((r) => { go = r; }), g);
    await withQuickPauses(async () => undefined, g);
    assert.notEqual(g.setTimeout, own.setTimeout);
    go(); await first;
    assert.equal(g.setTimeout, own.setTimeout);
  });

  test('a browser without MessageChannel keeps its own timers', async () => {
    const { g, own } = slowTimers();
    await withQuickPauses(async () => { assert.equal(g.setTimeout, own.setTimeout); }, { ...g, MessageChannel: undefined } as never);
  });
});
