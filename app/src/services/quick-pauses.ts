// The zip library (JSZip inside the PptxGenJS file) pauses with setTimeout(f, 0) after every small step, some 5,500 times for a
// full deck, and a browser stretches each nested pause to at least 4 ms: about 20 seconds of waiting for under one second of
// work. The vendored file is never edited (D-038), so while `work` runs a pause of 0 ms goes through a MessageChannel: still a
// task of its own, in the same order, so the page keeps responding, but without the 4 ms. A pause with a length, and everything
// after `work` ends, is the browser's own. A handle given here is cleared by clearTimeout as usual.

type Timers = Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'> & { MessageChannel?: typeof MessageChannel };

let running = 0;
let restore: (() => void) | null = null;

function install(g: Timers): () => void {
  const Channel = g.MessageChannel;
  if (!Channel) return () => undefined;
  const own = { set: g.setTimeout, clear: g.clearTimeout };
  const waiting = new Map<number, () => void>();
  const order: number[] = [];
  const channel = new Channel();
  // Far below zero, so a handle of ours is never one of the browser's
  let next = -1_000_000;
  channel.port1.onmessage = () => {
    const id = order.shift();
    const f = id === undefined ? undefined : waiting.get(id);
    if (id !== undefined) waiting.delete(id);
    f?.();
  };
  const set = function (this: unknown, f: unknown, ms?: number, ...args: unknown[]): unknown {
    if (typeof f !== 'function' || (ms !== undefined && ms > 0)) return (own.set as unknown as (...a: unknown[]) => unknown).call(g, f, ms, ...args);
    const id = next--;
    waiting.set(id, () => { (f as (...a: unknown[]) => void)(...args); });
    order.push(id);
    channel.port2.postMessage(0);
    return id;
  } as unknown as typeof g.setTimeout;
  const clear = function (this: unknown, id?: unknown): void {
    if (typeof id === 'number' && waiting.delete(id)) return;
    (own.clear as unknown as (x: unknown) => void).call(g, id);
  } as unknown as typeof g.clearTimeout;
  g.setTimeout = set;
  g.clearTimeout = clear;
  return () => {
    if (g.setTimeout === set) g.setTimeout = own.set;
    if (g.clearTimeout === clear) g.clearTimeout = own.clear;
    // what is still waiting runs by the browser's own timer; then the channel is closed
    for (const id of order) { const f = waiting.get(id); if (f) own.set.call(g, f, 0); }
    waiting.clear();
    channel.port1.close();
  };
}

/** Runs `work` with quick 0 ms pauses; the browser's own timers are back when the last running `work` ends, also on an error. */
export async function withQuickPauses<T>(work: () => Promise<T>, g: Timers = globalThis): Promise<T> {
  if (running++ === 0) restore = install(g);
  try {
    return await work();
  } finally {
    if (--running === 0) { restore?.(); restore = null; }
  }
}
