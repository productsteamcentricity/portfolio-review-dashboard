// covers: CR-0020 CR-0027 CIO-E2 OD-13 U-17 (ticket W235) the current dashboard's CIO pages agree with its IPS rows and its other slides
// W-235: on the current dashboard (index.html run whole, headless: its engine and its own UI script, tests/parity/both-live.ts)
// no CIO sentence contradicts an IPS allocation row of the same scope or an earlier slide of the same deck. On both parity
// books: every sentence of the two CIO pages that quotes an allocation row (equity, debt, REITs and InvITs, commodities;
// tests/helpers/allocation-quotes.ts, the reader the new dashboard's test uses) reads the row's actual as the page's own IPS
// tab computes it (window.getIPSData on the scope's model, one decimal) and the row's status, at family scope and at each
// client's; in the default deck the CIO slide's sentences read the IPS Profile Compliance slide's printed rows (two
// decimals, its status column), the "as labelled" equity reads the Asset Allocation slide's Equity row, and the earlier
// observation and SWOT slides (whose figures are measured otherwise) are not in the deck. Synthetic books.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteOf, type Quote } from '../helpers/allocation-quotes.ts';
import { liveScopeModel, liveSide, liveText } from './cio-both.ts';
import { runLive, type BookInput } from './both-live.ts';
import { bookById } from './both-books.ts';
import { roundShare4 } from '../../app/src/engine/ips.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const PARTICULARS: Record<string, string> = { effEq: 'Equity', effDebt: 'Debt', reit: 'REITs/ INVITs', commodity: 'Commodities (Gold &amp; Others)' };
const sentences = (t: string): string[] => t.split('\n').map((l) => l.replace(/^(- |\d+\. )/, '')).flatMap((l) => l.split(/(?<=\.)\s+(?=[A-Z0-9])/));
/** The status of a row by the band and the actual (percent), as the IPS tab reads it: at four decimals (KI-550, CR-0033). */
function sideOf(actualPct: number, band: string): Quote['side'] {
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)%$/.exec(band) ?? /^()(\d+(?:\.\d+)?)%$/.exec(band);
  if (!m) throw new Error(`band ${band}`);
  const lo = m[1] === '' ? 0 : Number(m[1]), hi = Number(m[2]), shown = roundShare4(actualPct);
  if (shown >= lo && shown <= hi) return 'inside';
  return hi === 0 ? 'none' : shown > hi ? 'above' : 'below';
}

async function slidesOf(deck: Uint8Array): Promise<string[][]> {
  const JSZip = (globalThis as Any).JSZip;
  const z = await JSZip.loadAsync(deck);
  const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)![0] - +b.match(/\d+/)![0]);
  const out: string[][] = [];
  for (const n of names) out.push(((await z.file(n).async('string')) as string).match(/<a:t>[^<]*<\/a:t>/g)?.map((q) => q.slice(5, -6)) ?? []);
  return out;
}

for (const id of ['family-a', 'sweep-1'] as const) {
  test(`W-235, ${id}: no CIO sentence contradicts an IPS row of its scope or another slide of the same deck`, async () => {
    const b = bookById(id as never) as BookInput;
    // the default deck, as the page's main download writes it
    const run = await runLive({ ...b, plan: [] });
    const slides = await slidesOf(run.deck);
    const title = (s: string[]): string => s[0] ?? '';
    const cio = slides.filter((s) => /^PORTFOLIO OBSERVATIONS( \(\d+\/\d+\))?$/.test(title(s)));
    const ips = slides.filter((s) => /^IPS PROFILE COMPLIANCE/.test(title(s))).flat();
    const alloc = slides.find((s) => title(s) === 'ASSET ALLOCATION');
    assert.ok(cio.length > 0 && ips.length > 0 && alloc, `${id}: the deck has the CIO page, the IPS slide and the Asset Allocation slide`);
    assert.equal(slides.filter((s) => /^PORTFOLIO OBSERVATIONS — CURRENT PORTFOLIO|^SWOT ANALYSIS/.test(title(s))).length, 0, `${id}: no earlier observation slide in the default deck`);
    // the IPS slide's printed rows: particulars, band, actual, status
    const slideRow = (k: string): { band: string; pct: number; status: string } => {
      const i = ips.indexOf(PARTICULARS[k]!);
      assert.ok(i >= 0, `${id}: the IPS slide prints ${PARTICULARS[k]}`);
      return { band: ips[i + 1]!, pct: Number(ips[i + 2]!.replace('%', '')), status: ips[i + 3]! };
    };
    let quoted = 0;
    for (const s of cio.flat().flatMap((t) => sentences(t.replace(/&apos;/g, '\'').replace(/&amp;/g, '&')))) {
      const q = quoteOf(s);
      if (!q) continue;
      quoted++;
      const r = slideRow(q.key);
      assert.equal(q.pct, Number(r.pct.toFixed(1)), `${id} deck: "${s}" against the IPS slide's ${r.pct}%`);
      const side = r.status === 'Within' ? 'inside' : sideOf(r.pct, r.band);
      assert.equal(q.side, side, `${id} deck: "${s}" against the IPS slide's ${r.status}`);
      // "as labelled, equity is X%": the Asset Allocation slide's Equity row (% of CMV)
      const lab = /as labelled, equity is (\d+\.\d)%/.exec(s);
      if (lab) { const i = alloc!.indexOf('Equity'); assert.equal(Number(lab[1]), Number(Number(alloc![i + 3]!.replace('%', '')).toFixed(1)), `${id} deck: ${s}`); }
    }
    assert.ok(quoted >= 1, `${id}: the CIO slide quotes an allocation row (${quoted})`);
    // the screen, at family scope and at each client's: the page's IPS tab on the same scope's model
    const live = await liveSide(id);
    const clients: Array<string | null> = [null, ...((live.model.clients ?? []) as Array<{ name: string }>).map((c) => c.name)];
    let screen = 0;
    for (const client of clients) {
      const m = liveScopeModel(live, id, client);
      const tab = live.input(m, client === null ? 'family' : `client:${client}`).ips!;
      const t = liveText(live, id, client).text;
      for (const s of sentences(t)) {
        const q = quoteOf(s);
        if (!q) continue;
        screen++;
        const row = tab.rows.find((x) => x[4] === q.key)!;
        const a = (tab.actuals[q.key] as number) * 100;
        assert.equal(q.pct, Number(a.toFixed(1)), `${id} ${client ?? 'family'}: "${s}" against the IPS tab's ${a.toFixed(2)}%`);
        assert.equal(q.side, sideOf(a, row[3][2]!), `${id} ${client ?? 'family'}: "${s}" against the IPS tab's band ${row[3][2]}`);
      }
    }
    assert.ok(screen >= clients.length, `${id}: ${screen} sentences on the screen quote an allocation row over ${clients.length} scopes`);
  });
}
